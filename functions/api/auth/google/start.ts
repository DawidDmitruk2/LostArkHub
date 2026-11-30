import { handleLoginStart, type Env } from "../../../../server/api";

export const onRequestGet = ({ request, env }: { request: Request; env: Env }) => handleLoginStart(request, env);
