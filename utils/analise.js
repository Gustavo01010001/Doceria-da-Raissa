// Análise das vendas para o painel da chef: o que mais vende, em que dias e horários
// chegam os pedidos, e dicas em português simples tiradas desses números.
//
// Recebe os pedidos já com "dia" (AAAA-MM-DD), "semana" (0 = domingo) e "hora" (0-23) no horário
// de Brasília (veja Pedido.buscarParaAnalise). Não mexe no banco: só faz contas.

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// Ordem em que os dias aparecem na tela (semana começando na segunda)
const ORDEM_DOS_DIAS = [1, 2, 3, 4, 5, 6, 0];
const FAIXAS = [
    { nome: 'Madrugada', curto: 'Madrug.', de: 0, ate: 6 },
    { nome: 'Manhã', curto: 'Manhã', de: 6, ate: 12 },
    { nome: 'Tarde', curto: 'Tarde', de: 12, ate: 18 },
    { nome: 'Noite', curto: 'Noite', de: 18, ate: 24 }
];

// Com poucos pedidos, um único cliente muda tudo. Abaixo disso a dica não aparece.
const MINIMO = {
    padraoDeDia: 5,      // dizer qual dia/horário vende mais
    diaFraco: 14,        // dizer qual dia vende menos
    tendencia: 3,        // unidades de um doce em cada metade do período
    combo: 2,            // vezes que dois doces saíram juntos
    cancelamentos: 5     // pedidos no total, pra falar de cancelamento
};

function dataMais(data, dias) {
    const d = new Date(data + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

function diasEntre(inicio, fim) {
    return Math.round((new Date(fim + 'T00:00:00Z') - new Date(inicio + 'T00:00:00Z')) / 86400000);
}

function porcentagem(parte, todo) {
    return todo > 0 ? Math.round((parte / todo) * 100) : 0;
}

function listaEmTexto(nomes) {
    if (nomes.length <= 1) return nomes.join('');
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
}

function horario(hora) {
    return `${hora % 24}h`;
}

// Soma por doce. Map (e não objeto comum) pra um nome tipo "__proto__" não dar problema.
function somarPorDoce(pedidos) {
    const soma = new Map();
    for (const pedido of pedidos) {
        for (const item of pedido.itens) {
            if (!soma.has(item.nome)) {
                soma.set(item.nome, { nome: item.nome, ids: new Set(), quantidade: 0, total: 0, pedidos: 0, tipo: item.tipo });
            }
            const doce = soma.get(item.nome);
            if (item.id) doce.ids.add(Number(item.id));
            doce.quantidade += item.quantidade;
            doce.total += item.preco * item.quantidade;
            doce.pedidos += 1;
        }
    }
    return soma;
}

function ordenar(doces) {
    return [...doces].sort((a, b) => b.quantidade - a.quantidade || b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Dois doces que aparecem juntos no mesmo pedido (pra sugerir combo)
function paresFrequentes(pedidos) {
    const pares = new Map();
    for (const pedido of pedidos) {
        const nomes = [...new Set(pedido.itens.map(item => item.nome))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        for (let i = 0; i < nomes.length; i++) {
            for (let j = i + 1; j < nomes.length; j++) {
                const chave = JSON.stringify([nomes[i], nomes[j]]);
                pares.set(chave, (pares.get(chave) || 0) + 1);
            }
        }
    }
    return [...pares.entries()]
        .map(([chave, vezes]) => ({ doces: JSON.parse(chave), vezes }))
        .sort((a, b) => b.vezes - a.vezes);
}

// Janela de 2 horas seguidas com mais pedidos (ex: 19h às 21h)
function melhorJanela(porHora) {
    let melhor = null;
    for (let hora = 0; hora < 24; hora++) {
        const pedidos = porHora[hora].pedidos + porHora[(hora + 1) % 24].pedidos;
        if (pedidos > 0 && (!melhor || pedidos > melhor.pedidos)) melhor = { de: hora, ate: hora + 2, pedidos };
    }
    return melhor;
}

function analisarVendas({ pedidos, produtos, dias, hoje }) {
    const validos = pedidos.filter(pedido => pedido.status !== 'cancelado');
    const cancelados = pedidos.length - validos.length;

    // Período real: se a loja começou há menos tempo que o período escolhido, conta só desde o
    // primeiro pedido (senão a média por dia fica baixa demais)
    const primeiroDia = pedidos.reduce((menor, pedido) => (pedido.dia < menor ? pedido.dia : menor), hoje);
    const diasCobertos = Math.max(1, Math.min(dias || Infinity, diasEntre(primeiroDia, hoje) + 1));
    const inicio = dataMais(hoje, -(diasCobertos - 1));
    const meio = dataMais(inicio, Math.floor(diasCobertos / 2));

    const total = validos.reduce((soma, pedido) => soma + pedido.total, 0);
    const unidades = validos.reduce((soma, pedido) => soma + pedido.itens.reduce((s, item) => s + item.quantidade, 0), 0);
    const resumo = {
        pedidos: validos.length,
        total,
        unidades,
        ticketMedio: validos.length ? total / validos.length : 0,
        unidadesPorPedido: validos.length ? unidades / validos.length : 0,
        cancelados,
        taxaCancelamento: porcentagem(cancelados, pedidos.length),
        diasCobertos
    };

    // Mais vendidos, com a tendência: compara a 1ª metade do período com a 2ª
    const somaGeral = somarPorDoce(validos);
    const primeiraMetade = somarPorDoce(validos.filter(pedido => pedido.dia < meio));
    const segundaMetade = somarPorDoce(validos.filter(pedido => pedido.dia >= meio));
    const ranking = ordenar(somaGeral.values()).map(doce => {
        const antes = primeiraMetade.get(doce.nome)?.quantidade || 0;
        const depois = segundaMetade.get(doce.nome)?.quantidade || 0;
        // Só fala em subir/cair com números que não sejam acaso
        const tendencia = antes >= MINIMO.tendencia && depois + antes >= MINIMO.tendencia * 2
            ? Math.round(((depois - antes) / antes) * 100)
            : null;
        return {
            nome: doce.nome,
            ids: doce.ids,
            tipo: doce.tipo,
            quantidade: doce.quantidade,
            total: doce.total,
            pedidos: doce.pedidos,
            participacao: porcentagem(doce.quantidade, unidades),
            tendencia
        };
    });

    // Dias da semana e horários (pelo momento em que o cliente mandou o pedido)
    const porDiaBruto = DIAS.map(nome => ({ nome, pedidos: 0, total: 0, doces: new Map() }));
    const porHora = Array.from({ length: 24 }, (_, hora) => ({ hora, pedidos: 0 }));
    const mapa = DIAS.map(() => FAIXAS.map(() => 0));
    for (const pedido of validos) {
        const dia = porDiaBruto[pedido.semana];
        dia.pedidos += 1;
        dia.total += pedido.total;
        for (const item of pedido.itens) dia.doces.set(item.nome, (dia.doces.get(item.nome) || 0) + item.quantidade);
        porHora[pedido.hora].pedidos += 1;
        mapa[pedido.semana][FAIXAS.findIndex(faixa => pedido.hora >= faixa.de && pedido.hora < faixa.ate)] += 1;
    }
    const porDia = ORDEM_DOS_DIAS.map(numero => {
        const dia = porDiaBruto[numero];
        const campeao = [...dia.doces.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0];
        return {
            numero,
            nome: dia.nome,
            pedidos: dia.pedidos,
            total: dia.total,
            campeao: campeao ? { nome: campeao[0], quantidade: campeao[1] } : null,
            faixas: mapa[numero]
        };
    });
    const maiorFaixa = Math.max(0, ...mapa.flat());
    const janela = melhorJanela(porHora);
    const diasOrdenados = [...porDia].sort((a, b) => b.pedidos - a.pedidos || b.total - a.total);
    const melhorDia = diasOrdenados[0].pedidos > 0 ? diasOrdenados[0] : null;
    const piorDia = diasOrdenados[diasOrdenados.length - 1];

    // Como os clientes pedem
    function contar(lista, chave) {
        const contagem = new Map();
        for (const pedido of lista) contagem.set(pedido[chave], (contagem.get(pedido[chave]) || 0) + 1);
        return [...contagem.entries()]
            .map(([nome, quantidade]) => ({ nome, quantidade, porcentagem: porcentagem(quantidade, lista.length) }))
            .sort((a, b) => b.quantidade - a.quantidade);
    }
    const encomendas = validos.filter(pedido => pedido.data_encomenda);
    const diaDasEncomendas = DIAS.map(nome => ({ nome, pedidos: 0 }));
    for (const pedido of encomendas) diaDasEncomendas[new Date(pedido.data_encomenda + 'T12:00:00Z').getUTCDay()].pedidos += 1;
    const diaPreferidoEncomenda = [...diaDasEncomendas].sort((a, b) => b.pedidos - a.pedidos)[0];
    const comoPedem = {
        entrega: contar(validos, 'entrega'),
        pagamento: contar(validos, 'pagamento'),
        encomendas: encomendas.length,
        prontaEntrega: validos.length - encomendas.length
    };

    // Cardápio: doces que não venderam e estoque que está acabando
    const vendeu = (produto) => ranking.find(doce => doce.ids.has(produto.id) || doce.nome === produto.nome);
    const aVenda = produtos.filter(produto => produto.disponivel);
    const semVenda = aVenda.filter(produto => !vendeu(produto));
    const estoque = [];
    for (const produto of produtos) {
        if (produto.tipo === 'encomenda' || produto.estoque === null || produto.estoque === undefined) continue;
        const doce = vendeu(produto);
        if (!doce) continue;
        const porDiaVendido = doce.quantidade / diasCobertos;
        const diasRestantes = porDiaVendido > 0 ? produto.estoque / porDiaVendido : Infinity;
        if (produto.estoque === 0 || diasRestantes < 3) {
            estoque.push({ nome: produto.nome, estoque: produto.estoque, porDia: porDiaVendido, diasRestantes });
        }
    }
    estoque.sort((a, b) => a.diasRestantes - b.diasRestantes);

    const combos = paresFrequentes(validos).filter(par => par.vezes >= MINIMO.combo);

    // ---- Dicas: frases curtas, da mais importante pra menos ----
    const dicas = [];
    const periodoTexto = dias ? `nos últimos ${diasCobertos} dias` : 'desde o começo';

    if (validos.length === 0) {
        dicas.push({
            tipo: 'ideia', icone: 'ph-megaphone',
            titulo: 'Ainda sem vendas nesse período',
            texto: 'Quando os pedidos começarem a chegar, aqui aparecem os doces campeões, os melhores dias e horários e dicas pra vender mais. Que tal divulgar o link da loja no Instagram?'
        });
    } else {
        if (validos.length < 10) {
            dicas.push({
                tipo: 'ideia', icone: 'ph-info',
                titulo: 'Poucos pedidos por enquanto',
                texto: `São ${validos.length} ${validos.length === 1 ? 'pedido' : 'pedidos'} ${periodoTexto}. As dicas já ajudam, mas ficam mais certeiras depois de uns 20 pedidos.`
            });
        }

        for (const item of estoque.slice(0, 2)) {
            dicas.push(item.estoque === 0
                ? {
                    tipo: 'atencao', icone: 'ph-package',
                    titulo: `${item.nome} acabou`,
                    texto: `Ele vende ${item.porDia >= 1 ? `uns ${Math.round(item.porDia)} por dia` : 'bem'} e está sem estoque. Faça mais e atualize o estoque no Cardápio pra não perder venda.`
                }
                : {
                    tipo: 'atencao', icone: 'ph-package',
                    titulo: `${item.nome} está acabando`,
                    texto: `Restam ${item.estoque}. No ritmo atual, dá pra ${item.diasRestantes < 1 ? 'menos de 1 dia' : `uns ${Math.round(item.diasRestantes)} ${Math.round(item.diasRestantes) === 1 ? 'dia' : 'dias'}`}. Bom momento pra preparar mais.`
                });
        }

        const campeao = ranking[0];
        dicas.push({
            tipo: 'boa', icone: 'ph-trophy',
            titulo: `${campeao.nome} é o campeão`,
            texto: `Saíram ${campeao.quantidade} ${campeao.quantidade === 1 ? 'unidade' : 'unidades'} (${campeao.participacao}% de tudo que vendeu). Deixe sempre no cardápio e use a foto dele pra divulgar a loja.`
        });

        if (validos.length >= MINIMO.padraoDeDia && melhorDia && janela) {
            // Horário de pico do dia mais forte (pode ser diferente do pico geral)
            const horasDoMelhorDia = Array.from({ length: 24 }, (_, hora) => ({ hora, pedidos: 0 }));
            for (const pedido of validos) if (pedido.semana === melhorDia.numero) horasDoMelhorDia[pedido.hora].pedidos += 1;
            const janelaDoDia = melhorJanela(horasDoMelhorDia);
            const mesmoHorario = janelaDoDia && janelaDoDia.de === janela.de;
            const antes = (janela.de + 23) % 24;
            dicas.push({
                tipo: 'ideia', icone: 'ph-clock',
                titulo: `Mais pedidos ${melhorDia.numero === 0 || melhorDia.numero === 6 ? 'no' : 'na'} ${melhorDia.nome.toLowerCase()} e das ${horario(janela.de)} às ${horario(janela.ate)}`,
                texto: `${melhorDia.nome} é o dia mais forte (${melhorDia.pedidos} ${melhorDia.pedidos === 1 ? 'pedido' : 'pedidos'}).`
                    + (janelaDoDia && !mesmoHorario ? ` Nesse dia, o pico é das ${horario(janelaDoDia.de)} às ${horario(janelaDoDia.ate)}.` : '')
                    + ` Poste no Instagram uma horinha antes ${janelaDoDia && !mesmoHorario ? 'desses horários' : `(lá pelas ${horario(antes)})`} e deixe a pronta entrega abastecida.`
            });
        }

        const subindo = ranking.filter(doce => doce.tendencia !== null && doce.tendencia >= 30).sort((a, b) => b.tendencia - a.tendencia)[0];
        if (subindo) {
            dicas.push({
                tipo: 'boa', icone: 'ph-trend-up',
                titulo: `${subindo.nome} está em alta`,
                texto: `Vendeu ${subindo.tendencia}% a mais na segunda metade do período. Aproveite: divulgue e garanta estoque.`
            });
        }

        if (combos.length > 0) {
            const [a, b] = combos[0].doces;
            dicas.push({
                tipo: 'ideia', icone: 'ph-gift',
                titulo: 'Ideia de combo',
                texto: `${a} e ${b} saíram juntos em ${combos[0].vezes} pedidos. Um combo dos dois, com um precinho especial, pode vender ainda mais.`
            });
        } else if (validos.length >= MINIMO.padraoDeDia && resumo.unidadesPorPedido < 1.5) {
            dicas.push({
                tipo: 'ideia', icone: 'ph-gift',
                titulo: 'A maioria leva só 1 doce',
                texto: `A média é de ${formatarNumero(resumo.unidadesPorPedido)} doce por pedido. Um combo (ex: "leve 3, pague menos") faz cada pedido valer mais.`
            });
        }

        const caindo = ranking.filter(doce => doce.tendencia !== null && doce.tendencia <= -40).sort((a, b) => a.tendencia - b.tendencia)[0];
        if (caindo) {
            dicas.push({
                tipo: 'atencao', icone: 'ph-trend-down',
                titulo: `${caindo.nome} vendeu menos`,
                texto: `${caindo.tendencia === -100 ? 'Não teve nenhum pedido' : `Caiu ${Math.abs(caindo.tendencia)}%`} na segunda metade do período. Uma foto nova, uma descrição mais caprichada ou uma promoção podem ajudar.`
            });
        }

        if (validos.length >= MINIMO.diaFraco && piorDia && melhorDia && piorDia.pedidos < melhorDia.pedidos / 2) {
            dicas.push({
                tipo: 'ideia', icone: 'ph-calendar-x',
                titulo: `${piorDia.nome} é o dia mais fraco`,
                texto: `${piorDia.pedidos === 0 ? 'Nenhum pedido' : `Só ${piorDia.pedidos} ${piorDia.pedidos === 1 ? 'pedido' : 'pedidos'}`} ${periodoTexto}. Uma promoção só nesse dia, ou um story lembrando da loja, pode movimentar.`
            });
        }

        if (semVenda.length > 0) {
            const nomes = semVenda.slice(0, 3).map(produto => produto.nome);
            const mais = semVenda.length - nomes.length;
            dicas.push({
                tipo: 'atencao', icone: 'ph-eye-slash',
                titulo: semVenda.length === 1 ? 'Um doce não vendeu' : `${semVenda.length} doces não venderam`,
                texto: `${listaEmTexto(nomes)}${mais > 0 ? ` e mais ${mais}` : ''} ${semVenda.length === 1 ? 'não teve' : 'não tiveram'} pedido ${periodoTexto}. Vale trocar a foto, melhorar a descrição ou o preço, ou tirar do cardápio por um tempo.`
            });
        }

        // Só quando um dia se destaca de verdade (pelo menos 35% das encomendas)
        if (encomendas.length >= 3 && diaPreferidoEncomenda.pedidos >= Math.max(2, encomendas.length * 0.35)) {
            dicas.push({
                tipo: 'ideia', icone: 'ph-calendar-heart',
                titulo: `Encomendas: o dia preferido é ${diaPreferidoEncomenda.nome.toLowerCase()}`,
                texto: `${diaPreferidoEncomenda.pedidos} de ${encomendas.length} encomendas foram pra esse dia. Separe ingredientes e tempo de produção na véspera.`
            });
        }

        if (pedidos.length >= MINIMO.cancelamentos && resumo.taxaCancelamento >= 20) {
            dicas.push({
                tipo: 'atencao', icone: 'ph-x-circle',
                titulo: `${resumo.taxaCancelamento}% dos pedidos foram cancelados`,
                texto: 'Responder rápido no WhatsApp e confirmar o pedido ajuda a cliente a não desistir.'
            });
        }
    }

    return {
        resumo,
        ranking: ranking.slice(0, 10).map(({ ids, ...doce }) => doce),
        porDia,
        porHora,
        maiorPorDia: Math.max(0, ...porDia.map(dia => dia.pedidos)),
        maiorPorHora: Math.max(0, ...porHora.map(hora => hora.pedidos)),
        faixas: FAIXAS,
        maiorFaixa,
        janela,
        melhorDia,
        comoPedem,
        combos: combos.slice(0, 3),
        dicas
    };
}

function formatarNumero(numero) {
    return numero.toFixed(1).replace('.', ',');
}

module.exports = { analisarVendas, DIAS, FAIXAS };
