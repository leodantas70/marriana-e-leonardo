// Dados públicos do convite. Nunca coloque senhas ou credenciais neste arquivo.
window.WEDDING_CONFIG = Object.freeze({
  pixHolder: 'Leonardo Rocha Dantas',
  pixPaymentUrl: 'https://cobranca.c6pix.com.br/01MAHDAKX8AP8MG8YDK5DK15W7',
  // Código público da cobrança Pix do C6. O site preenche o valor de cada presente.
  pixBaseCode: '00020101021126330014br.gov.bcb.pix0111114471876795204000053039865802BR5921LEONARDO ROCHA DANTAS6009SAO PAULO622905251MAHDAMGPF8CMB2TRRAFC3P6K6304446C',
  // Links reutilizáveis do C6 por valor do presente. totalCents é o total cobrado no cartão.
  giftCardLinks: {
    50: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCEE460AECFNSS2KHR515F', totalCents: 5000 },
    100: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCJ2H7S0GG5FJT7VPHD43F', totalCents: 10437 },
    150: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCPJC93T2TKYQ1KSW6NEZN', totalCents: 15706 },
    200: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCTD384773D0XQYWB6HQHF', totalCents: 20940 },
    250: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCY42AHPJBSZJ1TCJBTNHV', totalCents: 26176 },
    300: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHCZZJCKK9BMR7YK35GNY9N', totalCents: 31410 },
    500: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHD1DA31XHCX70ZEXCNXWKH', totalCents: 52351 },
    1000: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHD3DMQZ00WQPC0WVHESM64', totalCents: 104700 },
    1500: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHD50M80G63H2GX4ENVJ8TR', totalCents: 157052 },
    2000: { url: 'https://checkout2.c6pay.com.br/payment-v2/01MAHD6P59W2A1G7GZRVP68863', totalCents: 209404 },
  },
  namedChildrenFromAge: 9,
  googleApiUrl: '',
});
