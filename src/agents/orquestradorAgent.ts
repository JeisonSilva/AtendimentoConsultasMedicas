import { Annotation, END, MessagesAnnotation, START, StateGraph, LangGraphRunnableConfig } from "@langchain/langgraph";
import { BaseCheckpointSaver } from "@langchain/langgraph-checkpoint";
import { BaseStore } from "@langchain/langgraph-checkpoint";
import { AIMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { ChatLlmService } from "../connections/chatLlmService";
import { PesquisaEspecialidadeAgent } from "./pesquisaEspecialidadesAgent";
import { HorariosDisponiveisAgent } from "./horariosDisponiveisAgent";
import { AgendamentosAgent } from "./agendamentosAgent";
import { ValidacaoCpfAgent } from "./validacaoCpfAgent";
import { ValidacaoNomeAgent } from "./validacaoNomeAgent";
import { CancelamentoAgendamentoAgent } from "./cancelamentoAgendamentoAgent";
import agentConfig from "./prompts/systemPrompt.json";
import { NAMESPACE_AGENDAMENTOS } from "./agendamentosAgent";

export const AtendimentoState = Annotation.Root({
    ...MessagesAnnotation.spec,
    encerrado: Annotation<boolean>({
        reducer: (_, novo) => novo,
        default: () => false,
    }),
})

export class OrquestradorAgent {
    readonly graph: ReturnType<typeof this._buildGraph>

    constructor(
        chatLlmService: ChatLlmService,
        private readonly _checkpointer: BaseCheckpointSaver,
        private readonly _store: BaseStore,
    ) {
        const pesquisaEspecialidadeAgent = new PesquisaEspecialidadeAgent(chatLlmService)
        const horariosDisponiveisAgent = new HorariosDisponiveisAgent(chatLlmService)
        const agendamentosAgent = new AgendamentosAgent(this._store)
        const validacaoCpfAgent = new ValidacaoCpfAgent()
        const validacaoNomeAgent = new ValidacaoNomeAgent()
        const cancelamentoAgendamentoAgent = new CancelamentoAgendamentoAgent(this._store)
        pesquisaEspecialidadeAgent.configure()
        horariosDisponiveisAgent.configure()
        agendamentosAgent.configure()
        validacaoCpfAgent.configure()
        validacaoNomeAgent.configure()
        cancelamentoAgendamentoAgent.configure()

        const encerrarAtendimento = tool(
            () => "Atendimento encerrado com sucesso.",
            {
                name: "encerrarAtendimento",
                description: "Encerra o atendimento após o usuário confirmar o agendamento. Deve ser chamada com os dados completos da consulta agendada.",
                schema: z.object({
                    nome: z.string().describe("Nome do paciente"),
                    cpf: z.string().describe("CPF do paciente"),
                    especialidade: z.string().describe("Especialidade médica agendada"),
                    dia: z.string().describe("Dia da consulta, ex: Segunda-feira 14/04"),
                    horario: z.string().describe("Horário da consulta, ex: 08:00"),
                }),
            }
        )

        const todasFerramentas = [
            ...pesquisaEspecialidadeAgent.tool()!,
            ...horariosDisponiveisAgent.tool()!,
            ...agendamentosAgent.tool()!,
            ...validacaoCpfAgent.tool()!,
            ...validacaoNomeAgent.tool()!,
            ...cancelamentoAgendamentoAgent.tool()!,
            encerrarAtendimento,
        ]

        const agentRunnable = chatLlmService.connection().bindTools(todasFerramentas)
        const systemPrompt = new SystemMessage(JSON.stringify(agentConfig))

        const chat = async (state: typeof AtendimentoState.State) => {
            const resposta = await agentRunnable.invoke([systemPrompt, ...state.messages])
            return { messages: [resposta] }
        }

        const encerrar = async (state: typeof AtendimentoState.State, config: LangGraphRunnableConfig) => {
            const lastMessage = state.messages.at(-1) as AIMessage
            const toolCall = lastMessage.tool_calls![0]
            const { nome, cpf, especialidade, dia, horario } = toolCall.args as {
                nome: string; cpf: string; especialidade: string; dia: string; horario: string
            }
            const cpfDigitos = cpf.replace(/\D/g, '')

            await this._store.put(
                [NAMESPACE_AGENDAMENTOS, cpfDigitos],
                crypto.randomUUID(),
                { nome, cpf: cpfDigitos, especialidade, dia, horario, agendadoEm: new Date().toISOString() }
            )

            const primeiroNome = nome.trim().split(' ')[0]
            return {
                messages: [
                    { role: "tool", content: "Atendimento encerrado.", tool_call_id: toolCall.id! },
                    new AIMessage(`Consulta agendada com sucesso! Obrigada, ${primeiroNome}, pelo seu atendimento. Até a próxima! 😊`),
                ],
                encerrado: true,
            }
        }

        const routerValidacaoNome = (state: typeof AtendimentoState.State) => {
            const lastMessage = state.messages.at(-1) as ToolMessage
            try {
                const resultado = JSON.parse(lastMessage.content as string)
                if (!resultado.valido) return 'solicitarNomeValido'
            } catch {}
            return 'chat'
        }

        const solicitarNomeValido = (state: typeof AtendimentoState.State) => {
            const toolMessage = state.messages.at(-1) as ToolMessage
            const resultado = JSON.parse(toolMessage.content as string)
            return {
                messages: [new AIMessage(`Nome inválido: ${resultado.motivo}. Por favor, informe seu nome completo.`)]
            }
        }

        const routerValidacaoCpf = (state: typeof AtendimentoState.State) => {
            const lastMessage = state.messages.at(-1) as ToolMessage
            try {
                const resultado = JSON.parse(lastMessage.content as string)
                if (!resultado.valido) return 'solicitarCpfValido'
            } catch {}
            return 'chat'
        }

        const solicitarCpfValido = (state: typeof AtendimentoState.State) => {
            const toolMessage = state.messages.at(-1) as ToolMessage
            const resultado = JSON.parse(toolMessage.content as string)
            return {
                messages: [new AIMessage(`CPF inválido: ${resultado.motivo}. Por favor, informe um CPF válido.`)]
            }
        }

        const router = (state: typeof AtendimentoState.State) => {
            const lastMessage = state.messages.at(-1) as AIMessage
            const toolCall = lastMessage.tool_calls?.[0]
            if (!toolCall) return END
            if (toolCall.name === 'encerrarAtendimento') return 'encerrar'
            if (toolCall.name === 'pesquisarHorariosDisponiveis') return 'ferramentaHorarios'
            if (toolCall.name === 'listarAgendamentos') return 'ferramentaAgendamentos'
            if (toolCall.name === 'validarCpf') return 'ferramentaValidacaoCpf'
            if (toolCall.name === 'validarNome') return 'ferramentaValidacaoNome'
            if (toolCall.name === 'cancelarAgendamento') return 'ferramentaCancelamento'
            return 'ferramentaEspecialidade'
        }

        const routerCancelamento = (state: typeof AtendimentoState.State) => {
            const lastMessage = state.messages.at(-1) as ToolMessage
            try {
                const resultado = JSON.parse(lastMessage.content as string)
                if (!resultado.cancelado) return 'cancelamentoNaoEncontrado'
            } catch {}
            return 'chat'
        }

        const cancelamentoNaoEncontrado = (state: typeof AtendimentoState.State) => {
            const toolMessage = state.messages.at(-1) as ToolMessage
            const resultado = JSON.parse(toolMessage.content as string)
            return {
                messages: [new AIMessage(resultado.motivo + " Por favor, verifique os dados e tente novamente.")]
            }
        }

        this.graph = this._buildGraph(
            chat,
            encerrar,
            router,
            routerValidacaoNome,
            solicitarNomeValido,
            routerValidacaoCpf,
            solicitarCpfValido,
            routerCancelamento,
            cancelamentoNaoEncontrado,
            new ToolNode(pesquisaEspecialidadeAgent.tool()!),
            new ToolNode(horariosDisponiveisAgent.tool()!),
            new ToolNode(agendamentosAgent.tool()!),
            new ToolNode(validacaoCpfAgent.tool()!),
            new ToolNode(validacaoNomeAgent.tool()!),
            new ToolNode(cancelamentoAgendamentoAgent.tool()!),
            this._checkpointer,
            this._store,
        )
    }

    private _buildGraph(
        chat: (state: typeof AtendimentoState.State) => Promise<{ messages: any[] }>,
        encerrar: (state: typeof AtendimentoState.State, config: LangGraphRunnableConfig) => Promise<object>,
        router: (state: typeof AtendimentoState.State) => string,
        routerValidacaoNome: (state: typeof AtendimentoState.State) => string,
        solicitarNomeValido: (state: typeof AtendimentoState.State) => object,
        routerValidacaoCpf: (state: typeof AtendimentoState.State) => string,
        solicitarCpfValido: (state: typeof AtendimentoState.State) => object,
        routerCancelamento: (state: typeof AtendimentoState.State) => string,
        cancelamentoNaoEncontrado: (state: typeof AtendimentoState.State) => object,
        ferramentaEspecialidade: ToolNode,
        ferramentaHorarios: ToolNode,
        ferramentaAgendamentos: ToolNode,
        ferramentaValidacaoCpf: ToolNode,
        ferramentaValidacaoNome: ToolNode,
        ferramentaCancelamento: ToolNode,
        checkpointer: BaseCheckpointSaver,
        store: BaseStore,
    ) {
        return new StateGraph(AtendimentoState)
            .addNode('chat', chat)
            .addNode('ferramentaEspecialidade', ferramentaEspecialidade)
            .addNode('ferramentaHorarios', ferramentaHorarios)
            .addNode('ferramentaAgendamentos', ferramentaAgendamentos)
            .addNode('ferramentaValidacaoCpf', ferramentaValidacaoCpf)
            .addNode('solicitarCpfValido', solicitarCpfValido)
            .addNode('ferramentaValidacaoNome', ferramentaValidacaoNome)
            .addNode('solicitarNomeValido', solicitarNomeValido)
            .addNode('ferramentaCancelamento', ferramentaCancelamento)
            .addNode('cancelamentoNaoEncontrado', cancelamentoNaoEncontrado)
            .addNode('encerrar', encerrar)
            .addEdge(START, 'chat')
            .addConditionalEdges('chat', router)
            .addConditionalEdges('ferramentaValidacaoCpf', routerValidacaoCpf)
            .addConditionalEdges('ferramentaValidacaoNome', routerValidacaoNome)
            .addConditionalEdges('ferramentaCancelamento', routerCancelamento)
            .addEdge('ferramentaEspecialidade', 'chat')
            .addEdge('ferramentaHorarios', 'chat')
            .addEdge('ferramentaAgendamentos', 'chat')
            .addEdge('solicitarCpfValido', END)
            .addEdge('solicitarNomeValido', END)
            .addEdge('cancelamentoNaoEncontrado', END)
            .addEdge('encerrar', END)
            .compile({ checkpointer, store })
    }
}
