import { getSiwxServerSession } from '@tuwaio/sdk/siwx/server';
import { cookies } from 'next/headers';

import { DEMO_SIGNING_SECRET } from '@/lib/authConfig';

/**
 * The session of the signed-in wallet, or `null`. It comes from the HttpOnly cookie set by /api/siwx/verify, never from
 * the browser.
 */
export async function getSession() {
  return getSiwxServerSession({ cookieSource: await cookies(), signingSecret: DEMO_SIGNING_SECRET });
}
