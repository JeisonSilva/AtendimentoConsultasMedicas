import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import { BaseStore } from "@langchain/langgraph-checkpoint";
import z from "zod";

export const NAMESPACE_AGENDAMENTOS = "agendamentos"

type Agendamento = {
    nome: string;
    cpf: string;
    especialidade: string;
    dia: string;
    horario: string;
    agendadoEm: string;
}

export class AgendamentosAgent {
    private _ferramentaAgendamentos?: DynamicStructuredTool<
        z.ZodObject<{ cpf: z.ZodString }>,
        { cpf: string },
        { cpf: string },
        string,
        unknown,
        "listarAgendamentos"
    >[]

    constructor(private readonly _store: BaseStore) {}

    configure(): void {
        const listarAgendamentos = tool(
            async ({ cpf }: { cpf: string }) => {
                const cpfDigitos = cpf.replace(/\D/g, '')
                const registros = await this._store.search([NAMESPACE_AGENDAMENTOS, cpfDigitos], { limit: 50 })

                if (registros.length === 0) {
                    return `Nenhum agendamento encontrado para o CPF ${cpf}.`
                }

                const agendamentos = registros.map(r => r.value as Agendamento)
                return JSON.stringify(agendamentos)
            },
            {
                name: "listarAgendamentos",
                description: "Lista os agendamentos de consultas de um paciente pelo CPF",
                schema: z.object({
                    cpf: z.string().describe("CPF do paciente, com ou sem formatação"),
                }),
            }
        )

        this._ferramentaAgendamentos = [listarAgendamentos]
    }

    tool() {
        return this._ferramentaAgendamentos
    }
}
