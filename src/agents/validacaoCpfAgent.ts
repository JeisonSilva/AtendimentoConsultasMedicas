import { DynamicStructuredTool, tool } from "@langchain/core/tools";
import z from "zod";

export class ValidacaoCpfAgent {
    private _ferramentaValidacaoCpf?: DynamicStructuredTool<
        z.ZodObject<{ cpf: z.ZodString }>,
        { cpf: string },
        { cpf: string },
        string,
        unknown,
        "validarCpf"
    >[]

    configure(): void {
        const validarCpf = tool(
            ({ cpf }: { cpf: string }) => {
                const digits = cpf.replace(/\D/g, '')

                if (digits.length !== 11) {
                    return JSON.stringify({ valido: false, motivo: "CPF deve conter 11 dígitos" })
                }

                if (/^(\d)\1{10}$/.test(digits)) {
                    return JSON.stringify({ valido: false, motivo: "CPF inválido: todos os dígitos são iguais" })
                }

                const calc = (factor: number) => {
                    let sum = 0
                    for (let i = 0; i < factor - 1; i++) {
                        sum += parseInt(digits[i]) * (factor - i)
                    }
                    const remainder = (sum * 10) % 11
                    return remainder >= 10 ? 0 : remainder
                }

                if (calc(10) !== parseInt(digits[9]) || calc(11) !== parseInt(digits[10])) {
                    return JSON.stringify({ valido: false, motivo: "CPF inválido: dígitos verificadores incorretos" })
                }

                return JSON.stringify({ valido: true, cpf: `${digits.slice(0,3)}.${digits.slice(3,6)}.${digits.slice(6,9)}-${digits.slice(9)}` })
            },
            {
                name: "validarCpf",
                description: "Valida um CPF brasileiro e retorna se é válido ou não",
                schema: z.object({
                    cpf: z.string().describe("CPF do paciente, com ou sem formatação"),
                }),
            }
        )

        this._ferramentaValidacaoCpf = [validarCpf]
    }

    tool() {
        return this._ferramentaValidacaoCpf
    }
}
