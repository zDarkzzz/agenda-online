# Agenda Online

App de agenda para manicure com **agendamento online**. A cliente abre um link (mandado pelo WhatsApp ou colocado no status), escolhe o serviço, o dia e o horário livre e faz o pedido. O pedido chega no app da manicure, que aceita ou recusa com um toque e avisa a cliente no WhatsApp.

- **App da manicure:** https://zdarkzzz.github.io/agenda-online/
- **Página da cliente:** o link aparece no app, em **Ajustes → Agenda online**.

## Como ligar a agenda online (uma vez só)

A agenda online usa o **Firebase**, um serviço gratuito do Google, para guardar os horários ocupados e os pedidos.

1. Entre em https://console.firebase.google.com com a sua conta Google e toque em **Criar um projeto**. Dê um nome (por exemplo, `agenda-online`). O Google Analytics pode ficar desligado.
2. No menu da esquerda, abra **Criação → Authentication → Vamos começar**. Em **Método de login**, ative **E-mail/senha** e salve.
3. No menu da esquerda, abra **Criação → Firestore Database → Criar banco de dados**. Escolha o local `southamerica-east1 (São Paulo)` e o **modo de produção**.
4. Ainda no Firestore, abra a aba **Regras**, apague tudo, cole o conteúdo do arquivo `firestore.rules` deste repositório e toque em **Publicar**.
5. Volte para a página inicial do projeto e toque no ícone **</>** (Web) para registrar um app. Dê um nome e toque em **Registrar app**. Não precisa ativar o Hosting.
6. Aparece um bloco com `const firebaseConfig = { ... }`. Copie os valores para o arquivo `firebase-config.js` deste repositório.
7. Em **Authentication → Configurações → Domínios autorizados**, adicione `zdarkzzz.github.io`.

Depois disso, abra o app, vá em **Ajustes → Agenda online**, toque em **Criar conta**, preencha o seu WhatsApp e os dias em que atende e toque em **Salvar e publicar**.

## O que fica na internet

- Os **horários ocupados** (só a hora de começo e de fim, sem nome de cliente), os serviços com preço e tempo, o nome do salão e o WhatsApp do salão.
- Os **pedidos** das clientes (nome, WhatsApp, serviço, dia e horário). Só a dona da conta consegue ler.
- As **reservas** dos horários já pedidos (só dia, hora e duração). Elas impedem que duas clientes peçam o mesmo horário e somem quando a dona aceita ou recusa o pedido.

- Os **cancelamentos** pedidos pela cliente no link pessoal (só o número do pedido e um código secreto). O app da dona confere o código antes de liberar o horário.
- A **lista de espera** (nome, WhatsApp, dia e serviço). Só a dona da conta consegue ler; os dias que já passaram saem sozinhos.
- O **aviso de novo pedido** (opcional): quando uma cliente pede, cancela ou remarca, a página avisa um script do Google (pasta `apps-script`), que manda um e-mail para a dona do salão. Vai só serviço, dia e hora, sem o nome da cliente. A dona liga o aviso pelo app, e o script confere a conta dela no Firebase antes de guardar o e-mail.
- A **cópia na nuvem**: uma cópia completa da agenda (clientes, pagamentos, pacotes, despesas), guardada sozinha a cada mudança. Só a dona da conta consegue ler. Serve para trocar de celular ou recuperar tudo se perder o aparelho.

Um aparelho nunca apaga uma cópia da nuvem que ele não conhece: num celular novo, o app pergunta se é para restaurar a cópia ou manter o que está no aparelho.

## Para testar sem o Firebase

Abra `index.html?teste` e `agendar.html?...&teste` no mesmo navegador. Os dados ficam só nesse navegador.
