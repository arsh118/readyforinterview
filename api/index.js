import appHandler from '../server/src/vercel.handler.js';

export default function handler(request, response) {
  const rewrittenUrl = new URL(request.url, 'http://vercel.local');
  const apiPath = rewrittenUrl.searchParams.get('__vercel_internal_path');

  if (apiPath !== null) {
    rewrittenUrl.searchParams.delete('__vercel_internal_path');
    rewrittenUrl.searchParams.delete('path');
    const path = apiPath
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    request.url = `/api/${path}${rewrittenUrl.search}`;
  }

  return appHandler(request, response);
}
