# MV FPS

Catálogo responsivo do jogo MV FPS. O site usa GitHub Pages para hospedagem e
Supabase para autenticação, banco de dados e armazenamento dos arquivos.

## Configuração do Supabase

1. Crie um projeto no [Supabase](https://supabase.com/).
2. No **SQL Editor**, execute todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Authentication → Users**, crie o usuário que será usado no ADM. Não há
   cadastro público no site.
4. Copie o UUID desse usuário e execute no SQL Editor, substituindo o valor:

   ```sql
   insert into public.mvfps_admins (user_id)
   values ('UUID-DO-USUARIO');
   ```

5. Em **Project Settings → API**, copie a Project URL e a chave `anon`/publishable.
   Preencha esses valores em [`config.js`](config.js).
6. Publique o repositório no GitHub Pages em **Settings → Pages**, escolhendo a
   branch `main` e a pasta `/ (root)`.

A chave publishable/anon é usada no navegador e não é uma senha. A segurança de
escrita é aplicada no banco e no Storage pelas políticas RLS definidas no SQL.
Nunca coloque a `service_role` key no site.

## Publicar uma versão

Abra **ADM**, entre com o usuário criado no Supabase e informe nome, versão,
arquivo do jogo e vídeo tutorial. Ao publicar, o arquivo e o vídeo são enviados
ao Storage e os metadados são gravados no banco. Cada publicação cria uma nova
versão, preservando as anteriores.

Na página pública, o visitante precisa assistir ao tutorial até o fim para
liberar o download daquela versão. Para aumentar ou reduzir os limites de
upload, ajuste `file_size_limit` dos buckets no `supabase/schema.sql` e também
os limites do plano/projeto no Supabase.
