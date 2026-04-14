import { BaseLanguageModelInput } from "@langchain/core/language_models/base";
import { AIMessage, AIMessageChunk, MessageStructure, MessageToolSet } from "@langchain/core/messages";
import { Runnable } from "@langchain/core/runnables";
import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import { ChatOpenAI, ChatOpenAICallOptions } from "@langchain/openai";
import z from "zod";
import { ChatLlmService } from "../connections/chatLlmService";
import { END, MessagesAnnotation } from "@langchain/langgraph";

type Horario = { dia: string; horarios: string[] };

export class HorariosDisponiveisAgent {
    private _chatOpenAi: ChatOpenAI;
    private _ferramentaHorarios?: DynamicStructuredTool<
        z.ZodObject<{ especialidade: z.ZodString }, "strip", z.ZodTypeAny, { especialidade: string }, { especialidade: string }>,
        { especialidade: string },
        { especialidade: string },
        string,
        unknown,
        "pesquisarHorariosDisponiveis"
    >[];

    constructor(chat: ChatLlmService) {
        this._chatOpenAi = chat.connection();
    }

    configure(): Runnable<BaseLanguageModelInput,
        AIMessageChunk<MessageStructure<MessageToolSet>>,
        ChatOpenAICallOptions> | undefined {

        const pesquisarHorariosDisponiveis = tool(
            ({ especialidade }: { especialidade: string }) => {

                const horarios: Record<string, Horario[]> = {
                    cardiologia: [
                        { dia: "Segunda-feira 14/04", horarios: ["08:00", "09:30", "14:00"] },
                        { dia: "Quarta-feira 16/04", horarios: ["10:00", "11:00", "15:30"] },
                    ],
                    dermatologia: [
                        { dia: "Terça-feira 15/04", horarios: ["09:00", "10:30", "16:00"] },
                        { dia: "Quinta-feira 17/04", horarios: ["08:30", "13:00"] },
                    ],
                    neurologia: [
                        { dia: "Segunda-feira 14/04", horarios: ["11:00", "14:30"] },
                        { dia: "Sexta-feira 18/04", horarios: ["09:00", "10:00", "16:30"] },
                    ],
                    pediatria: [
                        { dia: "Quarta-feira 16/04", horarios: ["08:00", "09:00", "10:00", "14:00"] },
                        { dia: "Quinta-feira 17/04", horarios: ["11:00", "15:00", "16:00"] },
                    ],
                    ginecologia: [
                        { dia: "Terça-feira 15/04", horarios: ["08:00", "11:00", "14:30"] },
                        { dia: "Sexta-feira 18/04", horarios: ["09:30", "10:30"] },
                    ],
                    ortopedia: [
                        { dia: "Segunda-feira 14/04", horarios: ["08:30", "10:00", "15:00"] },
                        { dia: "Quarta-feira 16/04", horarios: ["13:00", "14:00", "16:00"] },
                    ],
                    oftalmologia: [
                        { dia: "Quinta-feira 17/04", horarios: ["08:00", "09:30", "11:00"] },
                        { dia: "Sexta-feira 18/04", horarios: ["14:00", "15:30"] },
                    ],
                    psiquiatria: [
                        { dia: "Terça-feira 15/04", horarios: ["13:00", "14:30", "16:00"] },
                        { dia: "Quinta-feira 17/04", horarios: ["09:00", "10:30"] },
                    ],
                    endocrinologia: [
                        { dia: "Segunda-feira 14/04", horarios: ["09:00", "10:30"] },
                        { dia: "Sexta-feira 18/04", horarios: ["08:00", "11:00", "14:00"] },
                    ],
                    gastroenterologia: [
                        { dia: "Quarta-feira 16/04", horarios: ["08:30", "10:00", "14:30"] },
                        { dia: "Quinta-feira 17/04", horarios: ["09:30", "15:00"] },
                    ],
                    urologia: [
                        { dia: "Terça-feira 15/04", horarios: ["08:00", "09:30", "11:00"] },
                        { dia: "Sexta-feira 18/04", horarios: ["13:00", "14:30", "16:00"] },
                    ],
                    pneumologia: [
                        { dia: "Segunda-feira 14/04", horarios: ["13:00", "14:00", "16:00"] },
                        { dia: "Quarta-feira 16/04", horarios: ["09:00", "10:30"] },
                    ],
                    oncologia: [
                        { dia: "Terça-feira 15/04", horarios: ["10:00", "11:00"] },
                        { dia: "Quinta-feira 17/04", horarios: ["14:00", "15:00", "16:30"] },
                    ],
                    reumatologia: [
                        { dia: "Quarta-feira 16/04", horarios: ["08:00", "09:30", "11:00"] },
                        { dia: "Sexta-feira 18/04", horarios: ["10:00", "15:30"] },
                    ],
                    nefrologia: [
                        { dia: "Segunda-feira 14/04", horarios: ["10:00", "11:30"] },
                        { dia: "Quinta-feira 17/04", horarios: ["08:30", "09:30", "14:00"] },
                    ],
                };

                const resultado = horarios[especialidade.toLowerCase()];
                if (!resultado) {
                    return `Nenhum horário disponível para a especialidade "${especialidade}".`;
                }
                return JSON.stringify(resultado);
            },
            {
                name: "pesquisarHorariosDisponiveis",
                description: "Retorna os dias e horários disponíveis para agendamento de uma especialidade médica",
                schema: z.object({
                    especialidade: z.string().describe("Nome da especialidade médica"),
                }),
            }
        );

        this._ferramentaHorarios = [pesquisarHorariosDisponiveis];
        return this._chatOpenAi.bindTools(this._ferramentaHorarios);
    }

    tool() {
        return this._ferramentaHorarios;
    }

    router(state: typeof MessagesAnnotation.State) {
        const lastMessage = state.messages.at(-1) as AIMessage;
        if (lastMessage.tool_calls?.length) {
            return 'ferramentaHorarios';
        }
        return END;
    }
}
