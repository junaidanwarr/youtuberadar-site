import type { Ctx } from '../../../server/env';
import { handle, json, requireSameOrigin } from '../../../server/http';
import { endSession } from '../../../server/auth';

export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    return json({ ok: true }, 200, { 'set-cookie': await endSession(request, env) });
  });
