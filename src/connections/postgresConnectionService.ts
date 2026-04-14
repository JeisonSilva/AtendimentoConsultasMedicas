import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { PostgresStore } from "@langchain/langgraph-checkpoint-postgres/store";
import pg from "pg";

export class PostgresConnectionService {
    private _pool: pg.Pool;

    constructor() {
        this._pool = new pg.Pool({
            connectionString: process.env.POSTGRES_URL,
        });
    }

    async checkpointer(): Promise<PostgresSaver> {
        const checkpointer = new PostgresSaver(this._pool);
        await checkpointer.setup();
        return checkpointer;
    }

    async store(): Promise<PostgresStore> {
        const store = PostgresStore.fromConnString(process.env.POSTGRES_URL!);
        await store.setup();
        return store;
    }

    async close(): Promise<void> {
        await this._pool.end();
    }
}
