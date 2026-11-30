import { handleConfig, type Env } from "../../../server/api";

export const onRequestGet = ({ env }: { env: Env }) => handleConfig(env);
