import { ChatOpenAI } from "@langchain/openai";

export class ChatLlmService {
  connection(): ChatOpenAI {
    const chatLlm = new ChatOpenAI({
      model: "openai/gpt-4o-mini",
      temperature: 0,
      configuration: {
        baseURL: "https://openrouter.ai/api/v1",
        apiKey: process.env.OPENROUTER_API_KEY,
      },
    });

    return chatLlm
  }
}
