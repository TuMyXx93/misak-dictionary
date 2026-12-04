import { type PagesFunction, type PagesProxyEnv, proxyToBackend } from '../_shared/proxy.ts';

export const onRequest: PagesFunction<PagesProxyEnv> = (context) => proxyToBackend(context);
