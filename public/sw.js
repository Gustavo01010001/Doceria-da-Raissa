// "Ajudante" do app instalado (service worker). Ele fica entre o app e a internet, mas aqui só faz
// uma coisa: se a internet cair, mostra uma página amigável de "sem internet" em vez da tela de
// erro do navegador. Todo o resto (vitrine, carrinho, painel, pedidos) vem sempre fresquinho do
// servidor, igual a abrir o link: nada de cardápio velho, preço velho ou carrinho errado.
//
// Mudou a página offline.html ou o ícone? Troque a VERSAO pra todo mundo receber a nova.
const VERSAO = 'v1';
const GAVETA = `doceria-${VERSAO}`;
const GUARDADOS = ['/offline.html', '/app/loja-icone-192.png'];

self.addEventListener('install', (evento) => {
    evento.waitUntil(caches.open(GAVETA).then(gaveta => gaveta.addAll(GUARDADOS)));
    self.skipWaiting();
});

// Versão nova: joga fora o que a versão antiga guardou
self.addEventListener('activate', (evento) => {
    evento.waitUntil(
        caches.keys()
            .then(nomes => Promise.all(nomes.filter(nome => nome !== GAVETA).map(nome => caches.delete(nome))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (evento) => {
    const pedido = evento.request;
    // Envios (POST: carrinho, pedido, login, painel) passam direto, sem o ajudante tocar
    if (pedido.method !== 'GET') return;

    // Abrir uma página: tenta a internet; se não tiver, mostra a página "sem internet"
    if (pedido.mode === 'navigate') {
        evento.respondWith(fetch(pedido).catch(() => caches.match('/offline.html')));
        return;
    }

    // O ícone que aparece na página "sem internet"
    const endereco = new URL(pedido.url);
    if (endereco.origin === self.location.origin && GUARDADOS.includes(endereco.pathname)) {
        evento.respondWith(fetch(pedido).catch(() => caches.match(endereco.pathname)));
    }
});
