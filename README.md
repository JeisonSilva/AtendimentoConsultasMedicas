# Atendimento Consultas Médicas

Chatbot multi-agente para atendimento e agendamento de consultas médicas via terminal, construído com **LangGraph** e **TypeScript**. A atendente virtual **Luisa** conduz o paciente por todo o fluxo de agendamento, consulta e cancelamento de consultas, com persistência em **PostgreSQL**.

---

## Funcionalidades

- Identificação do paciente com validação de nome e CPF
- Listagem de especialidades médicas disponíveis
- Consulta de horários disponíveis por especialidade
- Agendamento de consultas com confirmação
- Listagem de agendamentos existentes por CPF
- Cancelamento de agendamentos
- Persistência de sessão e histórico via PostgreSQL (checkpointer + store)

---

## Arquitetura

O projeto utiliza o padrão de **orquestrador + agentes especializados** com LangGraph `StateGraph`.

```
src/
├── index.ts                          # Ponto de entrada — loop de chat no terminal
├── agents/
│   ├── orquestradorAgent.ts          # Grafo de estados, roteamento e coordenação
│   ├── pesquisaEspecialidadesAgent.ts # Tool: lista especialidades médicas
│   ├── horariosDisponiveisAgent.ts   # Tool: horários disponíveis por especialidade
│   ├── agendamentosAgent.ts          # Tool: lista agendamentos do paciente por CPF
│   ├── cancelamentoAgendamentoAgent.ts # Tool: cancela um agendamento
│   ├── validacaoCpfAgent.ts          # Tool: valida CPF brasileiro
│   ├── validacaoNomeAgent.ts         # Tool: valida nome do paciente
│   └── prompts/
│       └── systemPrompt.json         # Configuração da personalidade e regras da Luisa
└── connections/
    ├── chatLlmService.ts             # Conexão com LLM via OpenRouter
    └── postgresConnectionService.ts  # Checkpointer e Store PostgreSQL
```

### Fluxo do grafo

```
START → chat → [router]
                 ├── ferramentaEspecialidade   → chat
                 ├── ferramentaHorarios        → chat
                 ├── ferramentaAgendamentos    → chat
                 ├── ferramentaValidacaoNome   → [válido → chat | inválido → solicitarNomeValido → END]
                 ├── ferramentaValidacaoCpf    → [válido → chat | inválido → solicitarCpfValido  → END]
                 ├── ferramentaCancelamento    → [cancelado → chat | não encontrado → cancelamentoNaoEncontrado → END]
                 ├── encerrar                  → END
                 └── END
```

### Persistência

| Mecanismo | Implementação | Responsabilidade |
|---|---|---|
| **Checkpointer** | `PostgresSaver` | Estado da conversa por thread (histórico de mensagens) |
| **Store** | `PostgresStore` | Agendamentos persistidos por CPF entre sessões |

Os agendamentos são armazenados no namespace `["agendamentos", cpf]`, permitindo busca e cancelamento diretamente pelo CPF do paciente.

---

## Pré-requisitos

- Node.js 20+
- Docker e Docker Compose
- Chave de API do [OpenRouter](https://openrouter.ai)

---

## Instalação

```bash
# Clone o repositório
git clone <url-do-repositorio>
cd AtendimentoConsultasMedicas

# Instale as dependências
npm install

# Configure as variáveis de ambiente
cp .env-example .env
# Edite o .env com sua OPENROUTER_API_KEY
```

---

## Configuração

Edite o arquivo `.env`:

```env
# Obrigatório
OPENROUTER_API_KEY=sua_chave_aqui
POSTGRES_URL=postgresql://postgres:postgres@localhost:5432/consultas_medicas

# Opcional — tracing com LangSmith
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=sua_chave_aqui
LANGSMITH_PROJECT=AtendimentoConsultasMedicas
```

---

## Uso

```bash
# 1. Suba o banco de dados
npm run db:up

# 2. Inicie o chatbot
npm run dev
```

Exemplo de conversa:

```
Atendimento Médico — digite "sair" para encerrar.

Bot: Olá! Sou a Luisa, responsável pelo atendimento de agendamentos médicos.
     Por favor, me informe seu nome completo.

Você: João Silva
Bot: Obrigada, João! Agora, por favor, me informe seu CPF.

Você: 123.456.789-09
Bot: Perfeito, João! O que você deseja fazer?
     (1) Consultar agendamentos  (2) Agendar consulta  (3) Cancelar agendamento
```

---

## Scripts disponíveis

| Comando | Descrição |
|---|---|
| `npm run dev` | Executa em modo desenvolvimento com `tsx` |
| `npm run build` | Compila o TypeScript para `dist/` |
| `npm start` | Executa a versão compilada |
| `npm run db:up` | Sobe o container PostgreSQL |
| `npm run db:down` | Para o container PostgreSQL |

---

## Tecnologias

| Tecnologia | Versão | Uso |
|---|---|---|
| [LangGraph](https://langchain-ai.github.io/langgraphjs/) | ^1.2.6 | Orquestração de agentes e grafo de estados |
| [LangChain](https://js.langchain.com) | ^1.1.38 | Integração com LLM e tools |
| [OpenRouter](https://openrouter.ai) | — | Acesso ao modelo LLM |
| [PostgreSQL](https://www.postgresql.org) | 16 | Persistência de sessões e agendamentos |
| [Zod](https://zod.dev) | ^3.24.0 | Validação de schemas das tools |
| [TypeScript](https://www.typescriptlang.org) | ^6.0.2 | Linguagem principal |
