import { handleData, type Env } from "../../server/api";

export const onRequest = ({ request, env }: { request: Request; env: Env }) => handleData(request, env);
