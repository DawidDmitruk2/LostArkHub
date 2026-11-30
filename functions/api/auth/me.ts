import { handleMe, type Env } from "../../../server/api";

export const onRequestGet = ({ request, env }: { request: Request; env: Env }) => handleMe(request, env);
