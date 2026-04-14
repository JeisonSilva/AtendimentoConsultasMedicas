import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import { BaseStore } from "@langchain/langgraph-checkpoint";
import z from "zod";
import { NAMESPACE_AGENDAMENTOS } from "./agendamentosAgent";

type Agendamento = {
    nome: string;
    cpf: string;
    especialidade: string;
    dia: string;
    horario: string;
    agendadoEm: string;
}

export class CancelamentoAgendamentoAgent {
    private _ferramentaCancelamento?: DynamicStructuredTool<
        z.ZodObject<{
            cpf: z.ZodString;
            especialidade: z.ZodString;
            dia: z.ZodString;
            horario: z.ZodString;
        }>,
        { cpf: string; especialidade: string; dia: string; horario: string },
        { cpf: string; especialidade: string; dia: string; horario: string },
        string,
        unknown,
        "cancelarAgendamento"
    >[]

    constructor(private readonly _store: BaseStore) {}

    configure(): void {
        const cancelarAgendamento = tool(
            async ({ cpf, especialidade, dia, horario }: {
                cpf: string; especialidade: string; dia: string; horario: string
            }) => {
                const cpfDigitos = cpf.replace(/\D/g, '')
                const registros = await this._store.search([NAMESPACE_AGENDAMENTOS, cpfDigitos], { limit: 50 })

                const alvo = registros.find(r => {
                    const v = r.value as Agendamento
                    return (
                        v.especialidade.toLowerCase() === especialidade.toLowerCase() &&
                        v.dia.toLowerCase() === dia.toLowerCase() &&
                        v.horario === horario
                    )
                })

                if (!alvo) {
                    return JSON.stringify({
                        cancelado: false,
                        motivo: `Nenhum agendamento encontrado para ${especialidade} em ${dia} às ${horario}.`
                    })
                }

                await this._store.delete([NAMESPACE_AGENDAMENTOS, cpfDigitos], alvo.key)

                return JSON.stringify({
                    cancelado: true,
                    mensagem: `Agendamento de ${especialidade} em ${dia} às ${horario} cancelado com sucesso.`
                })
            },
            {
                name: "cancelarAgendamento",
                description: "Cancela um agendamento específico do paciente identificado pelo CPF, especialidade, dia e horário",
                schema: z.object({
                    cpf: z.string().describe("CPF do paciente"),
                    especialidade: z.string().describe("Especialidade do agendamento a cancelar"),
                    dia: z.string().describe("Dia do agendamento, ex: Segunda-feira 14/04"),
                    horario: z.string().describe("Horário do agendamento, ex: 08:00"),
                }),
            }
        )

        this._ferramentaCancelamento = [cancelarAgendamento]
    }

    tool() {
        return this._ferramentaCancelamento
    }
}
