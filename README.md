# Nós Dois ❤️

Primeiro protótipo web instalável do aplicativo privado do casal.

## O que já está no protótipo
- Cadastro e login por e-mail/senha com Supabase Auth.
- Chat de texto com atualização em tempo real.
- Interface responsiva para celular e computador.
- Base inicial de sinalização para chamadas WebRTC de áudio/vídeo.

## O que ainda precisa ser configurado/testado
- Criar o projeto Supabase e preencher as variáveis `.env`.
- Cadastrar exatamente os dois usuários permitidos na tabela `couple_members`.
- Testar chamadas em redes/dispositivos diferentes.
- Para chamadas confiáveis em redes restritas, configurar um serviço TURN. O STUN público incluído é apenas um ponto de partida; não garante conexão em todas as redes.
- Notificações push, envio de fotos/áudios e histórico/limpeza de sinais ainda não estão implementados.
- Antes de usar com dados reais, revisar políticas, retenção e segurança.

## Rodar localmente
1. Instale Node.js LTS.
2. Copie `.env.example` para `.env` e preencha a URL e a chave pública do Supabase.
3. No painel Supabase, execute `supabase/schema.sql` no SQL Editor.
4. `npm install`
5. `npm run dev`

## Segurança importante
Use somente a chave pública/anon (ou publishable) no navegador. Nunca coloque `service_role` ou segredo privado no frontend. Não compartilhe senha. As políticas RLS devem permanecer ativadas.

## Publicar
O projeto pode ser publicado como site estático em Cloudflare Pages ou serviço equivalente. Para instalar, abra o endereço no navegador do celular e use "Adicionar à tela inicial".
