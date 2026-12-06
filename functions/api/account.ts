import { handleDeleteAccount, type Env } from "../../server/api";

export const onRequest = ({ request, env }: { request: Request; env: Env }) => handleDeleteAccount(request, env);
