import { handleLogin, type Env } from "../../../server/api";

export const onRequestPost = ({ request, env }: { request: Request; env: Env }) => handleLogin(request, env);
