import { BaseLanguageModelInput } from "@langchain/core/language_models/base";
import { AIMessage, AIMessageChunk, MessageStructure, MessageToolSet } from "@langchain/core/messages";
import { Runnable } from "@langchain/core/runnables";
import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import { ChatOpenAI, ChatOpenAICallOptions } from "@langchain/openai";
import z from "zod";
import { ChatLlmService } from "../connections/chatLlmService";
import { END, MessagesAnnotation } from "@langchain/langgraph";

export class PesquisaEspecialidadeAgent {
  private _chatOpenAi?: ChatOpenAI;
    private _ferramentaEspecialidades?: DynamicStructuredTool<z.ZodObject<{ especialidade: z.ZodString; }, "strip", z.ZodTypeAny, { especialidade: string; }, { especialidade: string; }>, { especialidade: string; }, { especialidade: string; }, string, unknown, "pesquisarEspecialidades">[];

  constructor(chat: ChatLlmService) {
    this._chatOpenAi = chat.connection();
  }

    configure():Runnable<BaseLanguageModelInput, 
        AIMessageChunk<MessageStructure<MessageToolSet>>, 
        ChatOpenAICallOptions> | undefined {
        
        const pesquisarEspecialidades = tool(
        ({ especialidade }: { especialidade: string }) => {

            const dados: Record<string, string> = {
            cardiologia: "Cuida do coração e sistema cardiovascular",
            dermatologia: "Trata doenças da pele, cabelo e unhas",
            neurologia: "Cuida do sistema nervoso (cérebro e nervos)",
            pediatria: "Atende crianças e adolescentes",
            ginecologia: "Saúde do sistema reprodutor feminino",
            ortopedia: "Trata ossos, músculos e articulações",
            oftalmologia: "Cuida da visão e dos olhos",
            psiquiatria: "Trata transtornos mentais",
            endocrinologia: "Cuida dos hormônios e metabolismo",
            gastroenterologia: "Trata o sistema digestivo",
            urologia: "Cuida do sistema urinário e reprodutor masculino",
            pneumologia: "Trata doenças dos pulmões",
            oncologia: "Cuida do tratamento de câncer",
            reumatologia: "Trata doenças autoimunes e articulares",
            nefrologia: "Cuida dos rins",
            };

            if(especialidade === 'todos'){
                return JSON.stringify(dados)
            }else{
                return dados[especialidade];
            }
            
        },
        {
            name: "pesquisarEspecialidades",
            description: "Pesquisa especialidades médicas",
            schema: z.object({
            especialidade: z.string().describe("Nome da especialidade medica"),
            }),
        })

        this._ferramentaEspecialidades = [pesquisarEspecialidades];
        return this._chatOpenAi!.bindTools(this._ferramentaEspecialidades);
    }

    tool(): DynamicStructuredTool<z.ZodObject<{ especialidade: z.ZodString; }, "strip", z.ZodTypeAny, { especialidade: string; }, { especialidade: string; }>, { especialidade: string; }, { especialidade: string; }, string, unknown, "pesquisarEspecialidades">[] | undefined{
        return this._ferramentaEspecialidades
    }

    router(state: typeof MessagesAnnotation.State) {
        const lastMessage = state.messages.at(-1) as AIMessage
        if (lastMessage.tool_calls?.length) {
            return 'ferramentaEspecialidade'
        }
        return END
    }

}
