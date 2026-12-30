// Texto de las guías públicas. Cada una responde lo que busca una institución antes de elegir cómo recibir donaciones.
// Direcciones, títulos y descripciones: ver pages.js.
export const GUIDE_CONTENT = {
  tzedakah: {
    es: {
      h1: 'La pushke de tu shul, también en el celular',
      intro: 'Una pushke digital es la alcancía de tzedaká de siempre, en una página web. Cada persona elige cuánto dar, desliza la moneda y paga desde donde esté. La plata llega directo a la cuenta de la institución.',
      sections: [
        { h: 'Por qué sumar una pushke digital', p: ['Cada vez menos gente lleva efectivo encima. La pushke de la entrada sigue ahí, pero muchos pasan de largo porque no tienen con qué. Con un link en el grupo de WhatsApp o un código QR en la cartelera, el que quiere dar puede hacerlo en el momento.', 'También llega a los que no están: el socio que se mudó, los hijos que viven lejos, el que se acordó de un iortzait un martes a la noche.'] },
        { h: 'Para qué la usan las comunidades', list: ['Tzedaká general, para sostener el shul durante el año', 'Kimjá de Pesaj y ayuda a familias antes de las fiestas', 'Kidushim, seudot y shiurim con dedicatoria', 'Obras, un Sefer Torá o la mikve, con una meta a la vista'] },
        { h: 'Cómo se arma', steps: ['Creá la alcancía con el nombre de tu comunidad. Queda publicada con su propia dirección, por ejemplo tushul.charitybox.app.', 'Conectá la cuenta de MercadoPago o Stripe donde querés recibir las donaciones.', 'Subí el logo, elegí el color y escribí el mensaje de agradecimiento.', 'Compartí el link en el grupo de la comunidad e imprimí un QR para la entrada.'] },
        { h: 'Con nombre, con dedicatoria o en silencio', p: ['Quien dona puede dejar su nombre y una dedicatoria, leilui nishmat o por una refuá shlemá, o donar de forma anónima. En ese caso en la página aparece solo el monto, sin el nombre.'] },
      ],
      faq: [
        ['¿Reemplaza a la pushke de siempre?', 'No, la acompaña. La de metal sigue en su lugar y la digital recibe a quienes no llevan efectivo o no están ese día.'],
        ['¿Cuánto cuesta?', 'Nada. CharityBox es gratis y no cobra comisión. Solo se descuenta la del medio de pago.'],
        ['¿Puedo tener varias causas a la vez?', 'Sí. Podés abrir todas las alcancías que quieras y ponerle a cada una su descripción y su meta.'],
      ],
    },
    en: {
      h1: 'Your synagogue’s tzedakah box, now on every phone',
      intro: 'A digital tzedakah box, or pushke, is the charity box you already know as a web page. People choose an amount, slide the coin in and pay from wherever they are. The money goes straight to your organization’s account.',
      sections: [
        { h: 'Why add a digital pushke', p: ['Fewer people carry cash every year. The box by the door is still there, but many walk past it because their pockets are empty. With a link in the community chat or a QR code on the notice board, anyone who wants to give can do it right then.', 'It also reaches people who aren’t in the room: the member who moved away, the children who live in another city, the person who remembered a yahrzeit on a Tuesday night.'] },
        { h: 'What communities use it for', list: ['General tzedakah that keeps the shul running all year', 'Maot chitim and help for families before the holidays', 'Kiddush, meal and class sponsorships with a dedication', 'Building work, a Torah scroll or a mikveh, with a goal in plain sight'] },
        { h: 'How to set it up', steps: ['Create the box with your community’s name. It goes live at its own address, such as yourshul.charitybox.app.', 'Connect your organization’s Stripe account, where the donations will arrive.', 'Upload your logo, choose your color and write your thank-you message.', 'Share the link with your community and print a QR code for the entrance.'] },
        { h: 'With a name, a dedication or quietly', p: ['Donors can leave their name and a dedication, in memory of someone or for a full recovery, or give anonymously. In that case the page shows the amount without the name.'] },
      ],
      faq: [
        ['Does it replace our regular tzedakah box?', 'No, it sits alongside it. The metal one stays where it is, and the digital one is there for people who don’t carry cash or can’t be there that day.'],
        ['What does it cost?', 'Nothing. CharityBox is free and takes no fee. Only Stripe’s processing fee applies.'],
        ['Can we run several causes at once?', 'Yes. Open as many boxes as you like and give each one its own description and goal.'],
      ],
    },
  },
  schools: {
    es: {
      h1: 'Donaciones para tu escuela, sin planillas ni sobres',
      intro: 'Una alcancía digital le da a tu escuela una página propia para recibir donaciones. Las familias y los egresados aportan desde el celular, y vos ves quién donó, cuánto y para qué.',
      sections: [
        { h: 'El problema de juntar plata en una escuela', p: ['Entre los sobres en el cuaderno, las transferencias sin nombre y la planilla que lleva una sola persona, cuesta saber cuánto se juntó. Y a los egresados y abuelos, que suelen querer ayudar, casi nunca les llega el pedido.', 'Con una página única, todos aportan en el mismo lugar y cada donación queda registrada sola.'] },
        { h: 'Campañas que funcionan bien', list: ['Fondo de becas para familias que no llegan a la cuota', 'Útiles, libros y computadoras', 'Viajes de estudio y campamentos', 'Arreglos del edificio, el patio o la biblioteca'] },
        { h: 'Consejos para que la campaña llegue a la meta', p: ['Poné una meta concreta y contá qué se hace con la plata. “Diez becas para 2027” convence más que “ayudá a la escuela”.', 'Proponé montos que signifiquen algo, como un cuaderno, un libro o un mes de comedor. Y avisá cuando falte poco: la barra de progreso está a la vista de todos.'] },
        { h: 'Cómo empezar', steps: ['Creá la alcancía con el nombre de la escuela.', 'Conectá la cuenta de la escuela o de la cooperadora.', 'Abrí una alcancía para cada campaña, con su meta.', 'Mandá el link por los grupos de cada grado y a los egresados.'] },
      ],
      faq: [
        ['¿Pueden entrar varias personas al panel?', 'Sí. Podés sumar administradores y personas que solo consultan, por ejemplo la dirección y la cooperadora.'],
        ['¿Puedo bajar la lista de donaciones?', 'Sí, desde el panel, en un archivo que se abre con Excel.'],
        ['¿La escuela paga algo?', 'No. CharityBox es gratis y no cobra comisión. Solo se descuenta la del medio de pago.'],
      ],
    },
    en: {
      h1: 'School fundraising without envelopes or spreadsheets',
      intro: 'A digital donation box gives your school its own page to receive donations. Families and alumni give from their phones, and you can see who gave, how much and what for.',
      sections: [
        { h: 'Why raising money at school is hard', p: ['Between envelopes in backpacks, transfers with no name on them and a spreadsheet only one person understands, it’s hard to know how much has come in. And alumni and grandparents, who often want to help, rarely hear about it.', 'With a single page, everyone gives in the same place and every donation is recorded for you.'] },
        { h: 'Campaigns that work well', list: ['A scholarship fund for families who can’t cover tuition', 'Supplies, books and computers', 'Field trips and camps', 'Repairs to the building, the playground or the library'] },
        { h: 'How to help a campaign reach its goal', p: ['Set a specific goal and say what the money will do. “Ten scholarships for 2027” is more convincing than “support our school”.', 'Suggest amounts that mean something, such as a notebook, a book or a month of lunches. And tell people when you’re close: the progress bar is there for everyone to see.'] },
        { h: 'How to start', steps: ['Create the box with your school’s name.', 'Connect the Stripe account of the school or the parents’ association.', 'Open a box for each campaign, with its own goal.', 'Send the link to every class group and to your alumni.'] },
      ],
      faq: [
        ['Can several people use the dashboard?', 'Yes. You can add administrators and view-only members, such as the principal and the parents’ association.'],
        ['Can I download the list of donations?', 'Yes, from the dashboard, as a file that opens in Excel.'],
        ['Does the school pay anything?', 'No. CharityBox is free and takes no fee. Only Stripe’s processing fee applies.'],
      ],
    },
  },
  nonprofits: {
    es: {
      h1: 'Una página de donaciones para tu fundación o comedor',
      intro: 'No hace falta tener un sitio web ni saber de programación. CharityBox le da a tu organización una página para recibir donaciones, con campañas, metas y la plata directo en tu cuenta.',
      sections: [
        { h: 'Qué tiene que tener una buena página de donaciones', list: ['Que se entienda en segundos quiénes son y para qué piden', 'Montos sugeridos, para que nadie tenga que pensar cuánto dar', 'Un avance visible: cuánto se juntó y cuánto falta', 'Que funcione bien en el celular, que es donde se abre casi siempre', 'Un agradecimiento después de donar'] },
        { h: 'Una campaña por necesidad', p: ['La gente dona más fácil cuando sabe a qué va su aporte. En lugar de un pedido general, abrí una alcancía para cada cosa: la comida del mes, el arreglo del techo, los abrigos del invierno.', 'Cada una tiene su descripción, su meta y su fecha de cierre, y todas quedan en la misma página.'] },
        { h: 'Cuentas claras', p: ['Cada donación queda registrada con fecha, monto, campaña y estado. Podés filtrarlas y descargarlas para rendir cuentas. Si sos varios, cada persona entra con su usuario y sus permisos.'] },
        { h: 'Cómo empezar', steps: ['Creá la alcancía con el nombre de tu organización.', 'Conectá la cuenta de MercadoPago o Stripe donde vas a recibir las donaciones.', 'Contá qué hacen y abrí la primera campaña.', 'Compartí el link en tus redes y ponelo en la biografía de Instagram.'] },
      ],
      faq: [
        ['¿CharityBox se queda con una parte?', 'No. No cobra comisión y nunca recibe ni retiene las donaciones. Solo se descuenta la del medio de pago.'],
        ['¿Cómo se sostiene si es gratis?', 'Las páginas muestran publicidad de Malka Digital, la empresa que hace CharityBox.'],
        ['¿Puedo usar mi propio dominio?', 'Sí, es lo único pago. Tu página puede estar en una dirección como donar.tuorganizacion.org.'],
      ],
    },
    en: {
      h1: 'A donation page for your nonprofit, without a website',
      intro: 'You don’t need a website or any technical skills. CharityBox gives your organization a page to receive donations, with campaigns, goals and the money paid straight into your account.',
      sections: [
        { h: 'What a good donation page needs', list: ['Visitors understand in seconds who you are and what you’re asking for', 'Suggested amounts, so nobody has to work out how much to give', 'Visible progress: how much has come in and how much is left', 'It works well on a phone, where most people will open it', 'A thank-you after the donation'] },
        { h: 'One campaign for each need', p: ['People give more easily when they know where their money goes. Instead of one general appeal, open a box for each thing: this month’s food, the roof repair, the winter coats.', 'Each one has its own description, goal and closing date, and they all live on the same page.'] },
        { h: 'Clear records', p: ['Every donation is recorded with its date, amount, campaign and status. You can filter and download them for your reports. If there are several of you, each person signs in with their own account and permissions.'] },
        { h: 'How to start', steps: ['Create the box with your organization’s name.', 'Connect your organization’s Stripe account, where the donations will arrive.', 'Say what you do and open your first campaign.', 'Share the link on social media and add it to your Instagram bio.'] },
      ],
      faq: [
        ['Does CharityBox take a cut?', 'No. It takes no fee and never receives or holds the donations. Only Stripe’s processing fee applies.'],
        ['How is it free?', 'The pages show ads from Malka Digital, the company that makes CharityBox.'],
        ['Can I use my own domain?', 'Yes, and it’s the only paid option. Your page can live at an address like give.yourorganization.org.'],
      ],
    },
  },
  mercadopago: {
    es: {
      h1: 'Cómo recibir donaciones con MercadoPago',
      intro: 'Si tu institución ya tiene cuenta de MercadoPago, podés empezar a recibir donaciones hoy. Hay tres formas de hacerlo, y la que conviene depende de cuánto quieras saber sobre cada aporte.',
      sections: [
        { h: '1. Pasar el alias', p: ['Es lo más rápido: compartís el alias o el CVU y te transfieren. Sirve para un pedido puntual entre conocidos.', 'La contra es el orden. Cada persona tiene que copiar el alias, abrir su aplicación y escribir el monto, y a vos te llega una transferencia que no dice para qué campaña era.'] },
        { h: '2. Un link de pago', p: ['Desde MercadoPago podés crear un link y mandarlo por WhatsApp. Es más cómodo para el que paga, pero está pensado para vender: no muestra quiénes son, cuánto se juntó ni cuánto falta para la meta.'] },
        { h: '3. Una alcancía digital', p: ['Es una página de tu institución, con tu logo, tus campañas y sus metas. El donante elige el monto, paga en MercadoPago y vuelve a un mensaje de agradecimiento. La plata entra a tu misma cuenta y cada donación queda anotada con su campaña, su nombre y su dedicatoria.', 'CharityBox te da esa página gratis y no cobra comisión: solo se descuenta la de MercadoPago por procesar el pago.'] },
        { h: 'Cómo conectar tu cuenta', steps: ['Creá la alcancía de tu institución.', 'Entrá al panel y abrí la sección de cobros.', 'Conectá la cuenta de MercadoPago de la institución. Las credenciales se guardan cifradas.', 'Elegí el nombre con el que te van a llegar las donaciones, para distinguirlas del resto de tus cobros.', 'Hacé una donación de prueba y compartí el link.'] },
      ],
      faq: [
        ['¿Cuánto tarda en llegar la plata?', 'Las donaciones se acreditan en tu cuenta de MercadoPago con los mismos plazos que cualquier otro cobro tuyo.'],
        ['¿Qué comisión cobra MercadoPago?', 'Depende del plazo de acreditación que tengas elegido en tu cuenta. Podés verla y cambiarla desde MercadoPago.'],
        ['¿Conviene una cuenta personal o de la institución?', 'La de la institución. Así las donaciones no se mezclan con la plata de una persona y es más fácil rendir cuentas.'],
      ],
    },
  },
}
