// A interface é um site estático (output: "export"): a mesma pasta out/ é publicada na Vercel e servida pela API
// no aplicativo de Windows. Ela conversa com a API em NEXT_PUBLIC_API_URL (vazio = o mesmo endereço da página).
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
