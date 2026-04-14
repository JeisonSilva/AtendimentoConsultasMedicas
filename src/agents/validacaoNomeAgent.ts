import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import z from "zod";

export class ValidacaoNomeAgent {
    private _ferramentaValidacaoNome?: DynamicStructuredTool<
        z.ZodObject<{ nome: z.ZodString }>,
        { nome: string },
        { nome: string },
        string,
        unknown,
        "validarNome"
    >[]

    configure(): void {
        const validarNome = tool(
            ({ nome }: { nome: string }) => {
                const nomeTrimado = nome.trim()

                if (nomeTrimado.length <= 4) {
                    return JSON.stringify({ valido: false, motivo: "O nome deve ter mais de 4 caracteres" })
                }

                return JSON.stringify({ valido: true, nome: nomeTrimado })
            },
            {
                name: "validarNome",
                description: "Valida se o nome do paciente possui mais de 4 caracteres",
                schema: z.object({
                    nome: z.string().describe("Nome informado pelo paciente"),
                }),
            }
        )

        this._ferramentaValidacaoNome = [validarNome]
    }

    tool() {
        return this._ferramentaValidacaoNome
    }
}
