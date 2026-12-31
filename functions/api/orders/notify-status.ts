interface CloudflareEnv {
  RESEND_API_KEY?: string;
  WHATSAPP_CLOUD_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  CALLMEBOT_API_KEY?: string;
}

interface PagesFunctionContext {
  env: CloudflareEnv;
}

export async function onRequestGet({ env }: PagesFunctionContext): Promise<Response> {
  const emailProvider = env.RESEND_API_KEY?.trim() ? 'resend' : null;
  const whatsappProvider =
    env.WHATSAPP_CLOUD_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim()
      ? 'whatsapp-cloud'
      : env.CALLMEBOT_API_KEY?.trim()
      ? 'callmebot'
      : null;

  return new Response(
    JSON.stringify({
      emailConfigured: Boolean(emailProvider),
      emailProvider,
      whatsappConfigured: Boolean(whatsappProvider),
      whatsappProvider,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    }
  );
}
