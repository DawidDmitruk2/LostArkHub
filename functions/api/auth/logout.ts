import { handleLogout, type Env } from "../../../server/api";

export const onRequestPost = ({ request, env }: { request: Request; env: Env }) => handleLogout(request, env);
