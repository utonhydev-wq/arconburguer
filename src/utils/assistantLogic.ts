import {
  ADICIONAIS,
  ALL_BURGERS,
  BEBIDAS,
  BRAND,
  BURGERS_100G,
  BURGERS_150G,
  MOLHO_EXTRA,
  MOLHOS,
  PORCOES,
} from '../data/menuData';
import { formatBRL, normalizeText } from './catalogLogic';
import { getPromotionValidityBadge, Promotion } from './promotionsLogic';
import { getStoreStatus } from './storeHours';

export interface AssistantReply {
  text: string;
  showWhatsAppCta?: boolean;
}

export const ASSISTANT_QUICK_CHIPS = [
  'Está aberto agora?',
  'Linha 150g Premium',
  'O que é Pressão?',
  'Endereço e entrega',
] as const;

export function generateAssistantReply(
  rawInput: string,
  now: Date = new Date(),
  activePromotions: ReadonlyArray<Promotion> = []
): AssistantReply {
  const q = normalizeText(rawInput);
  const status = getStoreStatus(now);

  // 0. Live Promotions from Firestore
  if (/\b(promocao|promocoes|promo|oferta|ofertas|desconto|combo)\b/.test(q)) {
    if (activePromotions.length === 0) {
      return {
        text:
          `No momento não temos promoções ativas cadastradas.\n\n` +
          `Mas nosso cardápio completo na brasa (Linha 100g, 150g Premium, porções e bebidas geladas) está disponível para você montar seu pedido!`,
        showWhatsAppCta: true,
      };
    }

    const promoLines = activePromotions.map((p) => {
      const pricePart =
        p.precoOriginal && p.precoOriginal > p.precoPromocional
          ? `De ${formatBRL(p.precoOriginal)} por ${formatBRL(p.precoPromocional)}`
          : `Por ${formatBRL(p.precoPromocional)}`;
      const validity = getPromotionValidityBadge(p);
      return `• ${p.titulo} (${pricePart}${validity ? ` • ${validity}` : ''})${
        p.descricao ? ` — ${p.descricao}` : ''
      }`;
    });

    return {
      text: `Promoções ativas agora na Arcon Burguer:\n${promoLines.join('\n')}\n\nQuer pedir alguma delas? Clique no botão do WhatsApp abaixo!`,
      showWhatsAppCta: true,
    };
  }

  // 1. Live hours / open or closed
  if (
    /\b(aberto|aberta|fechado|fechada|horario|hora|funciona|funcionamento|abre|fecha|hoje|segunda|sabado|domingo)\b/.test(
      q
    )
  ) {
    const liveLine = status.isOpen
      ? `Estamos ABERTOS agora (${status.currentTimeFormatted}, horário de Brasília) e funcionamos hoje até ${status.closesAt}!`
      : `No momento estamos FECHADOS (${status.currentTimeFormatted}). Abriremos ${status.nextOpenText}.`;

    return {
      text:
        `${liveLine}\n\nHorários da Arcon Burguer:\n` +
        `• Segunda: Fechado\n` +
        `• Terça a Sexta: 18:00 às 22:30\n` +
        `• Sábado: 18:00 às 23:00\n` +
        `• Domingo: 18:00 às 22:30`,
      showWhatsAppCta: true,
    };
  }

  // 2. Pressure scale / names origin
  if (
    /\b(pressao|manometro|nomes|nome|gas|gases|refrigerista|escala|significa)\b/.test(q)
  ) {
    return {
      text:
        `A Arcon Burguer é a 1ª hamburgueria para refrigerista do Brasil! Os nomes homenageiam gases refrigerantes e termos da área (R-22, R-410a, 500 psi, Vácuo).\n\n` +
        `O manômetro indica o nível de "Pressão" (tamanho/fome) de 1/5 a 5/5:\n` +
        `• 1/5 a 2/5: 1 blend 100g (R-22, R-134b, R-410a, R-32)\n` +
        `• 3/5 a 4/5: Duplos 100g ou 150g Premium (R-404a, R-600, 500 psi, Águia)\n` +
        `• 5/5: Pressão máxima! (R-290 triplo 100g ou Vácuo 150g com carne de sol e coalho).`,
    };
  }

  // 3. Specific burger match
  const matchedBurger = ALL_BURGERS.find((b) => {
    const normName = normalizeText(b.name);
    const compactName = normName.replace(/[-\s]/g, '');
    const compactQuery = q.replace(/[-\s]/g, '');
    return q.includes(normName) || (compactName.length >= 3 && compactQuery.includes(compactName));
  });
  if (matchedBurger) {
    const highlight = matchedBurger.sauceHighlight
      ? `\nDestaque: ${matchedBurger.sauceHighlight}.`
      : '';
    return {
      text:
        `${matchedBurger.name} (Linha ${matchedBurger.line}) — ${formatBRL(matchedBurger.price)}\n` +
        `Pressão ${matchedBurger.pressure}/5\n` +
        `Ingredientes: ${matchedBurger.description}${highlight}\n\n` +
        `Você pode montar e adicionar molhos ou extras direto no card dele no cardápio!`,
    };
  }

  // 4. 150g Premium line
  if (/\b(150g|150|premium|carne de sol|catupiry|australiano)\b/.test(q)) {
    const list = BURGERS_150G.map(
      (b) => `• ${b.name} (${formatBRL(b.price)} • Pressão ${b.pressure}/5)`
    ).join('\n');
    return {
      text:
        `Nossa Linha 150g - Premium é feita na brasa com combinações exclusivas:\n${list}\n\n` +
        `Destaques: o Vácuo vai no pão australiano com carne de sol, coalho e geleia de abacaxi com pimenta; o Águia leva catupiry empanado e bacon caramelizado; o 500 psi une carne 150g, disco de toscana e cream cheese!`,
    };
  }

  // 5. 100g line / burgers / recommendation
  if (
    /\b(100g|100|burger|burguer|hamburguer|cheddar|triplo|duplo|cardapio|recomenda|indica|mais vendido|fome)\b/.test(
      q
    )
  ) {
    const list100 = BURGERS_100G.map(
      (b) => `• ${b.name}: ${formatBRL(b.price)} (Pressão ${b.pressure}/5)`
    ).join('\n');
    return {
      text:
        `Na Linha 100g na brasa temos:\n${list100}\n\n` +
        `Do R-22 ao R-32 você escolhe o molho incluso. Do R-404a ao R-290 o destaque é o molho à base de cheddar! Se quiser algo ainda mais robusto, confira a Linha 150g Premium (500 psi, Vácuo e Águia por R$ 32,00).`,
    };
  }

  // 6. Portions
  if (/\b(porcao|porcoes|batata|coxinha|onion|petisco|entrada)\b/.test(q)) {
    const list = PORCOES.map((p) =>
      p.variants
        ? `• ${p.name}: P ${formatBRL(p.variants[0].price)} / M ${formatBRL(p.variants[1].price)}`
        : `• ${p.name}: ${formatBRL(p.price)}`
    ).join('\n');
    return {
      text: `Nossas Porções quentinhas:\n${list}`,
    };
  }

  // 7. Drinks
  if (
    /\b(bebida|bebidas|refrigerante|coca|guarana|agua|suco|limoneto|milk|shake|gelad)\b/.test(q)
  ) {
    const list = BEBIDAS.map((b) => `• ${b.name}: ${formatBRL(b.price)}`).join('\n');
    return {
      text: `Nossas Bebidas bem geladas:\n${list}`,
    };
  }

  // 8. Sauces & Add-ons
  if (
    /\b(molho|molhos|adicional|adicionais|extra|piscina|barbecue|maionese|mostarda|bacon|coalho)\b/.test(
      q
    )
  ) {
    const molhosStr = MOLHOS.map((m) => `${m.name} (${formatBRL(m.price)})`).join(', ');
    const extrasStr = MOLHO_EXTRA.map((m) => `${m.name} (${formatBRL(m.price)})`).join(', ');
    const addStr = ADICIONAIS.map((a) => `${a.name} (${formatBRL(a.price)})`).join(', ');
    return {
      text:
        `Você pode escolher na hora de montar o burger ou pedir à parte:\n\n` +
        `• Molhos: ${molhosStr}.\n` +
        `• Molho Extra: ${extrasStr}.\n` +
        `• Adicionais: ${addStr}.`,
    };
  }

  // 9. Delivery, fee, payment, location, Instagram, Google review
  if (
    /\b(entrega|delivery|taxa|frete|endereco|onde|localizacao|prazeres|jaboatao|retirada|pagamento|pix|cartao|dinheiro|instagram|avaliar|google|whatsapp|contato)\b/.test(
      q
    )
  ) {
    return {
      text:
        `Estamos em ${BRAND.locationLabel}.\n` +
        `• Pedidos: Delivery ou Retirada no Local.\n` +
        `• Taxa de entrega: confirmada no WhatsApp conforme o seu endereço (não cobramos taxas ocultas).\n` +
        `• Pagamento: Pix, Dinheiro (com opção de troco), Cartão de Crédito e Débito.\n` +
        `• Instagram: ${BRAND.instagramHandle} | WhatsApp: ${BRAND.whatsappDisplay}.`,
      showWhatsAppCta: true,
    };
  }

  // Fallback helpful answer with live status
  return {
    text:
      `Olá! Sou o atendimento rápido da Arcon Burguer — Na Brasa.\n` +
      `Status agora: ${status.detailedLabel}.\n\n` +
      `Posso te ajudar com nossos hambúrgueres (100g e 150g Premium), escala de pressão, porções, bebidas, molhos/adicionais, horários ou localização em Prazeres! Se preferir falar direto com a equipe, clique no botão abaixo.`,
    showWhatsAppCta: true,
  };
}
