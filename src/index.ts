import "dotenv/config";
import { ChatLlmService } from "./connections/chatLlmService";
import { PostgresConnectionService } from "./connections/postgresConnectionService";
import { OrquestradorAgent } from "./agents/orquestradorAgent";
import { AIMessage, HumanMessage } from "@langchain/core/messages";

async function main() {
    const postgresService = new PostgresConnectionService()
    const [checkpointer, store] = await Promise.all([
        postgresService.checkpointer(),
        postgresService.store(),
    ])

    const { graph } = new OrquestradorAgent(new ChatLlmService(), checkpointer, store)

    const config = { configurable: { thread_id: crypto.randomUUID() } }
    const readline = await import('readline')
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    const pergunta = (prompt: string) => new Promise<string>(resolve => rl.question(prompt, resolve))

    console.log('Atendimento Médico — digite "sair" para encerrar.\n')

    const inicioResult = await graph.invoke({ messages: [new HumanMessage("Inicie o atendimento")] }, config)
    console.log('Bot:', (inicioResult.messages.at(-1) as AIMessage).content, '\n')

    while (true) {
        const input = await pergunta('Você: ')
        const result = await graph.invoke({ messages: [new HumanMessage(input)] }, config)
        console.log('Bot:', (result.messages.at(-1) as AIMessage).content, '\n')

        if (result.encerrado || input.trim().toLowerCase() === 'sair') {
            rl.close()
            await postgresService.close()
            break
        }
    }
}

main()
