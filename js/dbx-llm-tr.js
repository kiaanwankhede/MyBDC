/* Translations of the built-in language model: whole sentences first (the sample reviews, the supplier feedback, everyday phrases),
   then a small dictionary with genders, plurals and word order. English, German, Spanish, French, Italian, Portuguese and Hindi. */
'use strict';
(L => {
  const LN = ['en', 'de', 'es', 'fr', 'it', 'pt', 'hi']; const { low, words, cap } = L;
  /* ---------- sentences: en, de, es, fr, it, pt, hi ({p} a product, {c} a city, {n} a number, {d} a date or another short text). Empty: not there, the dictionary helps ---------- */
  const S = [
    ['The {p} is wonderful, warm and full of flavour. The team remembered my order from last week.', '{p} ist wunderbar, warm und voller Geschmack. Das Team hat sich an meine Bestellung von letzter Woche erinnert.', '{p} es maravilloso, caliente y lleno de sabor. El equipo recordó mi pedido de la semana pasada.', '{p} est merveilleux, chaud et plein de saveur. L\'équipe s\'est souvenue de ma commande de la semaine dernière.', '{p} è meraviglioso, caldo e pieno di sapore. Il team si è ricordato del mio ordine della settimana scorsa.', '{p} é maravilhoso, quente e cheio de sabor. A equipe lembrou do meu pedido da semana passada.', '{p} शानदार, गरम और स्वाद से भरपूर है। टीम को पिछले हफ्ते का मेरा ऑर्डर याद था।'],
    ['Best cookies in {c}! My children ask for the {p} every Saturday.', 'Die besten Kekse in {c}! Meine Kinder fragen jeden Samstag nach {p}.', '¡Las mejores galletas de {c}! Mis hijos piden {p} todos los sábados.', 'Les meilleurs biscuits de {c} ! Mes enfants demandent {p} tous les samedis.', 'I migliori biscotti di {c}! I miei figli chiedono {p} ogni sabato.', 'Os melhores biscoitos de {c}! Meus filhos pedem {p} todo sábado.', '{c} की सबसे अच्छी कुकीज़! मेरे बच्चे हर शनिवार {p} मांगते हैं।'],
    ['Friendly people, clean shop and the {p} was still warm. I will come back.', 'Freundliche Leute, sauberer Laden und {p} war noch warm. Ich komme wieder.', 'Gente amable, tienda limpia y {p} todavía estaba caliente. Volveré.', 'Des gens sympathiques, une boutique propre et {p} était encore chaud. Je reviendrai.', 'Persone gentili, negozio pulito e {p} era ancora caldo. Tornerò.', 'Pessoas simpáticas, loja limpa e {p} ainda estava quente. Vou voltar.', 'मिलनसार लोग, साफ दुकान और {p} अभी भी गरम था। मैं फिर आऊंगा।'],
    ['I ordered a box of {p} for the office and everybody loved it.', 'Ich habe eine Schachtel {p} für das Büro bestellt, und alle waren begeistert.', 'Pedí una caja de {p} para la oficina y a todos les encantó.', 'J\'ai commandé une boîte de {p} pour le bureau et tout le monde a adoré.', 'Ho ordinato una scatola di {p} per l\'ufficio ed è piaciuta a tutti.', 'Pedi uma caixa de {p} para o escritório e todos adoraram.', 'मैंने ऑफिस के लिए {p} का एक डिब्बा मंगाया और सबको बहुत पसंद आया।'],
    ['The {p} was fine, but a bit too sweet for me. Service was quick.', '{p} war in Ordnung, aber mir etwas zu süß. Der Service war schnell.', '{p} estaba bien, pero un poco demasiado dulce para mí. El servicio fue rápido.', '{p} était correct, mais un peu trop sucré pour moi. Le service était rapide.', '{p} andava bene, ma era un po\' troppo dolce per me. Il servizio è stato veloce.', '{p} estava bom, mas um pouco doce demais para mim. O atendimento foi rápido.', '{p} ठीक था, लेकिन मेरे लिए थोड़ा ज़्यादा मीठा था। सेवा तेज़ थी।'],
    ['Good taste, small portion for the price. The shop in {c} was very full.', 'Guter Geschmack, kleine Portion für den Preis. Der Laden in {c} war sehr voll.', 'Buen sabor, porción pequeña para el precio. La tienda de {c} estaba muy llena.', 'Bon goût, petite portion pour le prix. La boutique de {c} était très pleine.', 'Buon sapore, porzione piccola per il prezzo. Il negozio di {c} era molto affollato.', 'Bom sabor, porção pequena para o preço. A loja de {c} estava muito cheia.', 'अच्छा स्वाद, कीमत के हिसाब से छोटी मात्रा। {c} की दुकान में बहुत भीड़ थी।'],
    ['I waited 25 minutes and the {p} was cold and hard. Nobody said sorry.', 'Ich habe 25 Minuten gewartet, und {p} war kalt und hart. Niemand hat sich entschuldigt.', 'Esperé 25 minutos y {p} estaba frío y duro. Nadie se disculpó.', 'J\'ai attendu 25 minutes et {p} était froid et dur. Personne ne s\'est excusé.', 'Ho aspettato 25 minuti e {p} era freddo e duro. Nessuno si è scusato.', 'Esperei 25 minutos e {p} estava frio e duro. Ninguém pediu desculpas.', 'मैंने 25 मिनट इंतज़ार किया और {p} ठंडा और सख्त था। किसी ने माफी नहीं मांगी।'],
    ['My order was wrong and there was no {p} left at noon. Very disappointing.', 'Meine Bestellung war falsch, und mittags war kein {p} mehr da. Sehr enttäuschend.', 'Mi pedido estaba mal y al mediodía ya no quedaba {p}. Muy decepcionante.', 'Ma commande était erronée et il ne restait plus de {p} à midi. Très décevant.', 'Il mio ordine era sbagliato e a mezzogiorno non c\'era più {p}. Molto deludente.', 'Meu pedido estava errado e ao meio-dia não havia mais {p}. Muito decepcionante.', 'मेरा ऑर्डर गलत था और दोपहर तक {p} खत्म हो गया था। बहुत निराशाजनक।'],
    ['Found the shop in {c} dirty and the coffee was bitter. Not again.', 'Der Laden in {c} war schmutzig und der Kaffee bitter. Nicht noch einmal.', 'La tienda de {c} estaba sucia y el café era amargo. No vuelvo.', 'La boutique de {c} était sale et le café était amer. Plus jamais.', 'Il negozio di {c} era sporco e il caffè era amaro. Mai più.', 'A loja de {c} estava suja e o café era amargo. Nunca mais.', '{c} की दुकान गंदी थी और कॉफी कड़वी थी। दोबारा नहीं।'],
    ['The barista explained which cookies are vegan. The {p} tasted just as good.', 'Der Barista hat erklärt, welche Kekse vegan sind. {p} hat genauso gut geschmeckt.', 'El barista explicó qué galletas son veganas. {p} estaba igual de bueno.', 'Le barista a expliqué quels biscuits sont véganes. {p} était tout aussi bon.', 'Il barista ha spiegato quali biscotti sono vegani. {p} era altrettanto buono.', 'O barista explicou quais biscoitos são veganos. {p} estava igualmente bom.', 'बरिस्ता ने बताया कि कौन सी कुकीज़ वीगन हैं। {p} भी उतना ही अच्छा था।'],
    ['Allergens are written next to every product, so my son could choose without worry.', 'Allergene stehen neben jedem Produkt, deshalb konnte mein Sohn ohne Sorge auswählen.', 'Los alérgenos están escritos junto a cada producto, así que mi hijo pudo elegir sin preocuparse.', 'Les allergènes sont indiqués à côté de chaque produit, mon fils a donc pu choisir sans crainte.', 'Gli allergeni sono scritti accanto a ogni prodotto, così mio figlio ha potuto scegliere senza preoccupazioni.', 'Os alérgenos estão escritos ao lado de cada produto, então meu filho pôde escolher sem preocupação.', 'हर उत्पाद के पास एलर्जी की जानकारी लिखी है, इसलिए मेरा बेटा बिना चिंता के चुन सका।'],
    ['The app order was ready after five minutes and the paper bag was neatly closed.', 'Die Bestellung über die App war nach fünf Minuten fertig und die Papiertüte ordentlich verschlossen.', 'El pedido por la aplicación estuvo listo en cinco minutos y la bolsa de papel estaba bien cerrada.', 'La commande par l\'application était prête en cinq minutes et le sac en papier était bien fermé.', 'L\'ordine dall\'app era pronto dopo cinque minuti e il sacchetto di carta era ben chiuso.', 'O pedido pelo aplicativo ficou pronto em cinco minutos e o saco de papel estava bem fechado.', 'ऐप से दिया ऑर्डर पाँच मिनट में तैयार था और काग़ज़ का बैग अच्छी तरह बंद था।'],
    ['Quiet corner, free Wi-Fi and very good coffee. I worked there for two hours.', 'Ruhige Ecke, kostenloses WLAN und sehr guter Kaffee. Ich habe dort zwei Stunden gearbeitet.', 'Rincón tranquilo, wifi gratis y muy buen café. Trabajé allí dos horas.', 'Coin tranquille, Wi-Fi gratuit et très bon café. J\'y ai travaillé deux heures.', 'Angolo tranquillo, Wi-Fi gratuito e caffè molto buono. Ci ho lavorato due ore.', 'Canto tranquilo, Wi-Fi grátis e café muito bom. Trabalhei lá por duas horas.', 'शांत कोना, मुफ़्त वाई-फ़ाई और बहुत अच्छी कॉफ़ी। मैंने वहाँ दो घंटे काम किया।'],
    ['Parking near the shop in {c} is difficult, but the staff is nice.', 'Parken in der Nähe des Ladens in {c} ist schwierig, aber das Personal ist nett.', 'Aparcar cerca de la tienda de {c} es difícil, pero el personal es amable.', 'Il est difficile de se garer près de la boutique de {c}, mais le personnel est gentil.', 'Parcheggiare vicino al negozio di {c} è difficile, ma il personale è gentile.', 'Estacionar perto da loja de {c} é difícil, mas os funcionários são simpáticos.', '{c} की दुकान के पास पार्किंग मुश्किल है, लेकिन कर्मचारी अच्छे हैं।'],
    ['The price of the {p} went up again. Still cheaper than at the airport.', 'Der Preis für {p} ist wieder gestiegen. Immer noch billiger als am Flughafen.', 'El precio de {p} ha vuelto a subir. Sigue siendo más barato que en el aeropuerto.', 'Le prix de {p} a encore augmenté. Toujours moins cher qu\'à l\'aéroport.', 'Il prezzo di {p} è aumentato di nuovo. Sempre meno caro che in aeroporto.', 'O preço de {p} subiu de novo. Ainda mais barato que no aeroporto.', '{p} की कीमत फिर बढ़ गई। फिर भी हवाई अड्डे से सस्ता है।'],
    ['Only three seats inside, so take your order with you.', 'Drinnen gibt es nur drei Plätze, also nehmen Sie Ihre Bestellung mit.', 'Solo hay tres asientos dentro, así que llévese su pedido.', 'Seulement trois places à l\'intérieur, alors emportez votre commande.', 'Solo tre posti all\'interno, quindi portate via il vostro ordine.', 'Só há três lugares lá dentro, então leve seu pedido.', 'अंदर सिर्फ़ तीन सीटें हैं, इसलिए अपना ऑर्डर साथ ले जाएँ।'],
    ['The card terminal was broken and nobody told us before we stood in line.', 'Das Kartenterminal war kaputt, und niemand hat es uns gesagt, bevor wir in der Schlange standen.', 'El terminal de tarjetas estaba roto y nadie nos avisó antes de hacer cola.', 'Le terminal de carte était en panne et personne ne nous a prévenus avant de faire la queue.', 'Il terminale per le carte era rotto e nessuno ci ha avvisato prima di metterci in fila.', 'O terminal de cartão estava quebrado e ninguém nos avisou antes de entrarmos na fila.', 'कार्ड मशीन ख़राब थी और लाइन में लगने से पहले किसी ने हमें नहीं बताया।'],
    ['The delivery came an hour late and half of the {p} was crushed.', 'Die Lieferung kam eine Stunde zu spät, und die Hälfte von {p} war zerdrückt.', 'La entrega llegó una hora tarde y la mitad de {p} estaba aplastada.', 'La livraison est arrivée avec une heure de retard et la moitié de {p} était écrasée.', 'La consegna è arrivata con un\'ora di ritardo e metà di {p} era schiacciata.', 'A entrega chegou uma hora atrasada e metade de {p} estava amassada.', 'डिलीवरी एक घंटा देर से आई और आधा {p} टूटा हुआ था।'],
    ['I asked about nuts in the {p} and the staff did not know. That is dangerous for people with allergies.', 'Ich habe nach Nüssen in {p} gefragt, und das Personal wusste es nicht. Das ist gefährlich für Menschen mit Allergien.', 'Pregunté si {p} lleva nueces y el personal no lo sabía. Eso es peligroso para las personas con alergias.', 'J\'ai demandé s\'il y avait des noix dans {p} et le personnel ne savait pas. C\'est dangereux pour les personnes allergiques.', 'Ho chiesto se {p} contiene noci e il personale non lo sapeva. È pericoloso per chi ha allergie.', 'Perguntei se {p} tem nozes e os funcionários não sabiam. Isso é perigoso para pessoas com alergias.', 'मैंने पूछा कि {p} में मेवे हैं या नहीं और कर्मचारियों को पता नहीं था। यह एलर्जी वाले लोगों के लिए ख़तरनाक है।'],
    ['The music was far too loud, the tables were sticky, and I got an unfriendly answer when I asked for a receipt.', 'Die Musik war viel zu laut, die Tische klebten, und ich bekam eine unfreundliche Antwort, als ich um eine Quittung bat.', 'La música estaba demasiado alta, las mesas estaban pegajosas y recibí una respuesta poco amable cuando pedí un recibo.', 'La musique était beaucoup trop forte, les tables collaient et on m\'a répondu sèchement quand j\'ai demandé un reçu.', 'La musica era troppo alta, i tavoli erano appiccicosi e ho ricevuto una risposta scortese quando ho chiesto lo scontrino.', 'A música estava alta demais, as mesas estavam grudentas e recebi uma resposta mal-educada quando pedi um recibo.', 'संगीत बहुत तेज़ था, मेज़ें चिपचिपी थीं और रसीद माँगने पर मुझे रूखा जवाब मिला।'],
    ['The delivery arrived two days earlier than promised, all parts were cleanly packed. Very satisfied.', 'Die Lieferung kam zwei Tage früher als zugesagt, alle Teile waren sauber verpackt. Sehr zufrieden.', 'La entrega llegó dos días antes de lo prometido, todas las piezas estaban bien embaladas. Muy satisfecho.', 'La livraison est arrivée deux jours plus tôt que promis, toutes les pièces étaient bien emballées. Très satisfait.'],
    ['Half of the cartons arrived wet and we had to stop the packing line for a day.', 'Die Hälfte der Kartons kam nass an, und wir mussten die Verpackungslinie einen Tag lang anhalten.', 'La mitad de las cajas llegó mojada y tuvimos que parar la línea de embalaje durante un día.', 'La moitié des cartons est arrivée mouillée et nous avons dû arrêter la ligne d\'emballage pendant une journée.'],
    ['Quality of the pump housings is good, but the customs papers were incomplete again.', 'Die Qualität der Pumpengehäuse ist gut, aber die Zollpapiere waren wieder unvollständig.', 'La calidad de las carcasas de bomba es buena, pero los papeles de aduana estaban otra vez incompletos.', 'La qualité des corps de pompe est bonne, mais les documents de douane étaient encore incomplets.'],
    ['The supplier answers quickly and the invoice arrived without errors.', 'Der Lieferant antwortet schnell, und die Rechnung kam ohne Fehler an.', 'El proveedor responde rápido y la factura llegó sin errores.', 'Le fournisseur répond vite et la facture est arrivée sans erreur.'],
    ['Wrong chair model delivered. The hotline exchanged it within three days without discussion.', 'Falsches Stuhlmodell geliefert. Die Hotline hat es innerhalb von drei Tagen ohne Diskussion umgetauscht.', 'Entregaron un modelo de silla equivocado. La línea de atención lo cambió en tres días sin discusión.', 'Mauvais modèle de chaise livré. La hotline l\'a échangé en trois jours sans discussion.'],
    ['The price per piece has risen by eight percent since January, without notice. That is not acceptable.', 'Preis pro Stück ist seit Januar um acht Prozent gestiegen, ohne Ankündigung. Das ist nicht in Ordnung.', 'El precio por pieza ha subido un ocho por ciento desde enero, sin aviso. Eso no está bien.', 'Le prix à la pièce a augmenté de huit pour cent depuis janvier, sans préavis. Ce n\'est pas acceptable.'],
    ['The delivery is two weeks late and nobody answers the phone.', 'Die Lieferung ist zwei Wochen zu spät, und niemand geht ans Telefon.', 'La entrega lleva dos semanas de retraso y nadie contesta al teléfono.', 'La livraison est en retard de deux semaines et personne ne répond au téléphone.'],
    ['New stretch film works well on the automatic wrapper. Please keep this quality.', 'Die neue Stretchfolie funktioniert gut auf dem automatischen Wickler. Bitte behalten Sie diese Qualität bei.', 'La nueva película elástica funciona bien en la envolvedora automática. Por favor, mantengan esta calidad.', 'Le nouveau film étirable fonctionne bien sur la banderoleuse automatique. Merci de garder cette qualité.'],
    ['Three flanges failed the pressure test. We blocked the batch and asked for a replacement.', 'Drei Flansche haben den Drucktest nicht bestanden. Wir haben die Charge gesperrt und um Ersatz gebeten.', 'Tres bridas no superaron la prueba de presión. Bloqueamos el lote y pedimos un reemplazo.', 'Trois brides ont échoué au test de pression. Nous avons bloqué le lot et demandé un remplacement.'],
    ['The motors arrived damaged because of bad packaging. We asked for a discount.', 'Die Motoren kamen wegen schlechter Verpackung beschädigt an. Wir haben um einen Rabatt gebeten.', 'Los motores llegaron dañados por mal embalaje. Pedimos un descuento.', 'Les moteurs sont arrivés endommagés à cause d\'un mauvais emballage. Nous avons demandé une remise.'],
    ['Excellent sensors, very precise. Documentation in English would help the technicians.', 'Ausgezeichnete Sensoren, sehr präzise. Eine Dokumentation auf Englisch würde den Technikern helfen.', 'Excelentes sensores, muy precisos. Una documentación en inglés ayudaría a los técnicos.', 'Excellents capteurs, très précis. Une documentation en anglais aiderait les techniciens.'],
    ['The new sales contact is very friendly and the quality certificate was complete.', 'Der neue Ansprechpartner im Vertrieb ist sehr freundlich, und das Qualitätszertifikat war vollständig.', 'El nuevo contacto comercial es muy amable y el certificado de calidad estaba completo.', 'Le nouveau contact commercial est très aimable et le certificat de qualité était complet.'],
    ['Order was fine. Nothing special to report.', 'Die Bestellung war in Ordnung. Nichts Besonderes zu berichten.', 'El pedido estaba bien. Nada especial que informar.', 'La commande était correcte. Rien de spécial à signaler.'],
    ['The invoice showed a freight charge that was not in the contract.', 'Die Rechnung enthielt Frachtkosten, die nicht im Vertrag standen.', 'La factura mostraba un cargo de flete que no estaba en el contrato.', 'La facture indiquait des frais de transport qui n\'étaient pas prévus au contrat.'],
    ['Delivery complete, delivery note is correct. Normal process.', 'Lieferung vollständig, Lieferschein stimmt. Normaler Ablauf.', 'Entrega completa, el albarán es correcto. Proceso normal.', 'Livraison complète, le bon de livraison est correct. Déroulement normal.'],
    ['Driver refused to unload at gate 3 and left. We had to pay for a second delivery.', 'Der Fahrer weigerte sich, an Tor 3 abzuladen, und fuhr weg. Wir mussten eine zweite Lieferung bezahlen.', 'El conductor se negó a descargar en la puerta 3 y se fue. Tuvimos que pagar una segunda entrega.', 'Le chauffeur a refusé de décharger à la porte 3 et est reparti. Nous avons dû payer une deuxième livraison.'],
    ['Replacement flanges passed the test and arrived in one week. Great support.', 'Die Ersatzflansche haben den Test bestanden und kamen in einer Woche an. Großartige Unterstützung.', 'Las bridas de repuesto superaron la prueba y llegaron en una semana. Gran apoyo.', 'Les brides de remplacement ont réussi le test et sont arrivées en une semaine. Excellent support.'],
    ['Duplicate payment in October, we are waiting for the credit note.', 'Doppelte Zahlung im Oktober, wir warten auf die Gutschrift.', 'Pago duplicado en octubre, estamos esperando la nota de crédito.', 'Paiement en double en octobre, nous attendons l\'avoir.'],
    ['One drum was leaking on arrival. The safety team had to step in.', 'Ein Fass war bei der Ankunft undicht. Das Sicherheitsteam musste eingreifen.', 'Un barril tenía una fuga a la llegada. El equipo de seguridad tuvo que intervenir.', "Un fût fuyait à l'arrivée. L'équipe de sécurité a dû intervenir."],
    ['Lead time went from 6 to 11 weeks. We need a second source if this stays.', 'Die Lieferzeit stieg von 6 auf 11 Wochen. Wir brauchen eine zweite Quelle, wenn das so bleibt.', 'El plazo de entrega pasó de 6 a 11 semanas. Necesitamos una segunda fuente si esto sigue así.', 'Le délai est passé de 6 à 11 semaines. Il nous faut une deuxième source si cela continue.'],
    ['Good prices and a simple web shop. The team likes it.', 'Gute Preise und ein einfacher Webshop. Das Team mag ihn.', 'Buenos precios y una tienda web sencilla. Al equipo le gusta.', 'De bons prix et une boutique en ligne simple. L\'équipe l\'apprécie.'],
    ['Many thanks for the quick help with the rush order on Friday!', 'Vielen Dank für die schnelle Hilfe bei der Eilbestellung am Freitag!', '¡Muchas gracias por la rápida ayuda con el pedido urgente del viernes!', 'Merci beaucoup pour l\'aide rapide avec la commande urgente de vendredi !'],
    ['Credit note for the wet cartons is still missing after five weeks and three reminders.', 'Die Gutschrift für die nassen Kartons fehlt nach fünf Wochen und drei Erinnerungen noch immer.', 'La nota de crédito por las cajas mojadas sigue faltando después de cinco semanas y tres recordatorios.', 'L\'avoir pour les cartons mouillés manque toujours après cinq semaines et trois rappels.'],
    ['Everything correct, punctual delivery.', 'Alles korrekt, pünktliche Lieferung.', 'Todo correcto, entrega puntual.', 'Tout est correct, livraison ponctuelle.'],
    ['Hello, how are you?', 'Hallo, wie geht es dir?', 'Hola, ¿cómo estás?', 'Bonjour, comment ça va ?', 'Ciao, come stai?', 'Olá, como você está?', 'नमस्ते, आप कैसे हैं?'],
    ['How are you?', 'Wie geht es dir?', '¿Cómo estás?', 'Comment ça va ?', 'Come stai?', 'Como você está?', 'आप कैसे हैं?'], ['Life is a beautiful journey.', 'Das Leben ist eine schöne Reise.', 'La vida es un hermoso viaje.', 'La vie est un beau voyage.', 'La vita è un bellissimo viaggio.', 'A vida é uma bela viagem.', 'जीवन एक सुंदर यात्रा है।'],
    ['Good morning', 'Guten Morgen', 'Buenos días', 'Bonjour', 'Buongiorno', 'Bom dia', 'सुप्रभात'], ['Good evening', 'Guten Abend', 'Buenas tardes', 'Bonsoir', 'Buonasera', 'Boa noite', 'शुभ संध्या'], ['Good night', 'Gute Nacht', 'Buenas noches', 'Bonne nuit', 'Buonanotte', 'Boa noite', 'शुभ रात्रि'], ['Hello', 'Hallo', 'Hola', 'Bonjour', 'Ciao', 'Olá', 'नमस्ते'], ['Goodbye', 'Auf Wiedersehen', 'Adiós', 'Au revoir', 'Arrivederci', 'Adeus', 'अलविदा'], ['Thank you', 'Danke', 'Gracias', 'Merci', 'Grazie', 'Obrigado', 'धन्यवाद'], ['Thank you very much', 'Vielen Dank', 'Muchas gracias', 'Merci beaucoup', 'Grazie mille', 'Muito obrigado', 'बहुत-बहुत धन्यवाद'], ['Please', 'Bitte', 'Por favor', 'S\'il vous plaît', 'Per favore', 'Por favor', 'कृपया'], ['Yes', 'Ja', 'Sí', 'Oui', 'Sì', 'Sim', 'हाँ'], ['No', 'Nein', 'No', 'Non', 'No', 'Não', 'नहीं'], ['Welcome', 'Willkommen', 'Bienvenido', 'Bienvenue', 'Benvenuto', 'Bem-vindo', 'स्वागत है'],
    ['Hello world', 'Hallo Welt', 'Hola mundo', 'Bonjour le monde', 'Ciao mondo', 'Olá mundo', 'नमस्ते दुनिया'], ['I love you', 'Ich liebe dich', 'Te quiero', 'Je t\'aime', 'Ti amo', 'Eu te amo', 'मैं तुमसे प्यार करता हूँ'], ['Where is the train station?', 'Wo ist der Bahnhof?', '¿Dónde está la estación de tren?', 'Où est la gare ?', 'Dov\'è la stazione?', 'Onde fica a estação de trem?', 'रेलवे स्टेशन कहाँ है?'], ['How much does it cost?', 'Wie viel kostet das?', '¿Cuánto cuesta?', 'Combien ça coûte ?', 'Quanto costa?', 'Quanto custa?', 'इसकी कीमत कितनी है?'], ['What time is it?', 'Wie spät ist es?', '¿Qué hora es?', 'Quelle heure est-il ?', 'Che ore sono?', 'Que horas são?', 'कितने बजे हैं?'], ['I do not understand', 'Ich verstehe nicht', 'No entiendo', 'Je ne comprends pas', 'Non capisco', 'Eu não entendo', 'मैं नहीं समझता'], ['Can you help me?', 'Können Sie mir helfen?', '¿Puede ayudarme?', 'Pouvez-vous m\'aider ?', 'Può aiutarmi?', 'Você pode me ajudar?', 'क्या आप मेरी मदद कर सकते हैं?'], ['I love this product', 'Ich liebe dieses Produkt', 'Me encanta este producto', 'J\'adore ce produit', 'Adoro questo prodotto', 'Eu adoro este produto', 'मुझे यह उत्पाद बहुत पसंद है'], ['I am happy', 'Ich bin glücklich', 'Estoy feliz', 'Je suis heureux', 'Sono felice', 'Estou feliz', 'मैं खुश हूँ'], ['I am sad', 'Ich bin traurig', 'Estoy triste', 'Je suis triste', 'Sono triste', 'Estou triste', 'मैं दुखी हूँ'], ['See you tomorrow', 'Bis morgen', 'Hasta mañana', 'À demain', 'A domani', 'Até amanhã', 'कल मिलते हैं'], ['Have a nice day', 'Einen schönen Tag noch', 'Que tenga un buen día', 'Bonne journée', 'Buona giornata', 'Tenha um bom dia', 'आपका दिन शुभ हो'], ['My order has not arrived', 'Meine Bestellung ist nicht angekommen', 'Mi pedido no ha llegado', 'Ma commande n\'est pas arrivée', 'Il mio ordine non è arrivato', 'Meu pedido não chegou', 'मेरा ऑर्डर नहीं पहुँचा है'], ['Please send me the invoice', 'Bitte senden Sie mir die Rechnung', 'Por favor, envíeme la factura', 'Veuillez m\'envoyer la facture', 'Per favore, mi invii la fattura', 'Por favor, envie-me a fatura', 'कृपया मुझे चालान भेजें'], ['The meeting is postponed', 'Das Treffen ist verschoben', 'La reunión se ha aplazado', 'La réunion est reportée', 'La riunione è rinviata', 'A reunião foi adiada', 'बैठक स्थगित कर दी गई है'],
    ['The invoice is due in {n} days.', 'Die Rechnung ist in {n} Tagen fällig.', 'La factura vence en {n} días.', 'La facture est à régler dans {n} jours.', 'La fattura scade tra {n} giorni.', 'A fatura vence em {n} dias.', 'चालान {n} दिनों में देय है।'],
    ['The payment is due in {n} days.', 'Die Zahlung ist in {n} Tagen fällig.', 'El pago vence en {n} días.', 'Le paiement est à effectuer dans {n} jours.', 'Il pagamento scade tra {n} giorni.', 'O pagamento vence em {n} dias.', 'भुगतान {n} दिनों में देय है।'],
    ['The invoice is due on {d}.', 'Die Rechnung ist am {d} fällig.', 'La factura vence el {d}.', 'La facture est à régler le {d}.', 'La fattura scade il {d}.', 'A fatura vence em {d}.', 'चालान {d} को देय है।'],
    ['The invoice is overdue.', 'Die Rechnung ist überfällig.', 'La factura está vencida.', 'La facture est en retard de paiement.', 'La fattura è scaduta.', 'A fatura está vencida.', 'चालान अतिदेय है।'],
    ['The invoice is {n} days overdue.', 'Die Rechnung ist seit {n} Tagen überfällig.', 'La factura lleva {n} días vencida.', 'La facture est en retard de {n} jours.', 'La fattura è scaduta da {n} giorni.', 'A fatura está vencida há {n} dias.', 'चालान {n} दिनों से अतिदेय है।'],
    ['Please pay the invoice within {n} days.', 'Bitte bezahlen Sie die Rechnung innerhalb von {n} Tagen.', 'Por favor, pague la factura en un plazo de {n} días.', 'Merci de régler la facture sous {n} jours.', 'Vi preghiamo di pagare la fattura entro {n} giorni.', 'Por favor, pague a fatura em até {n} dias.', 'कृपया {n} दिनों के भीतर चालान का भुगतान करें।'],
    ['We have received your payment.', 'Wir haben Ihre Zahlung erhalten.', 'Hemos recibido su pago.', 'Nous avons bien reçu votre paiement.', 'Abbiamo ricevuto il vostro pagamento.', 'Recebemos o seu pagamento.', 'हमें आपका भुगतान मिल गया है।'],
    ['We have not received your payment yet.', 'Wir haben Ihre Zahlung noch nicht erhalten.', 'Todavía no hemos recibido su pago.', 'Nous n\'avons pas encore reçu votre paiement.', 'Non abbiamo ancora ricevuto il vostro pagamento.', 'Ainda não recebemos o seu pagamento.', 'हमें अभी तक आपका भुगतान नहीं मिला है।'],
    ['Please find the invoice attached.', 'Anbei erhalten Sie die Rechnung.', 'Adjuntamos la factura.', 'Veuillez trouver la facture ci-jointe.', 'In allegato trovate la fattura.', 'Segue em anexo a fatura.', 'कृपया संलग्न चालान देखें।'],
    ['Please send us the invoice again.', 'Bitte senden Sie uns die Rechnung noch einmal.', 'Por favor, envíenos la factura de nuevo.', 'Merci de nous renvoyer la facture.', 'Vi preghiamo di inviarci di nuovo la fattura.', 'Por favor, envie-nos a fatura novamente.', 'कृपया हमें चालान फिर से भेजें।'],
    ['Thank you for your order.', 'Vielen Dank für Ihre Bestellung.', 'Gracias por su pedido.', 'Merci pour votre commande.', 'Grazie per il vostro ordine.', 'Obrigado pelo seu pedido.', 'आपके ऑर्डर के लिए धन्यवाद।'],
    ['Thank you for your message.', 'Vielen Dank für Ihre Nachricht.', 'Gracias por su mensaje.', 'Merci pour votre message.', 'Grazie per il vostro messaggio.', 'Obrigado pela sua mensagem.', 'आपके संदेश के लिए धन्यवाद।'],
    ['Your order has been shipped.', 'Ihre Bestellung wurde versandt.', 'Su pedido ha sido enviado.', 'Votre commande a été expédiée.', 'Il vostro ordine è stato spedito.', 'O seu pedido foi enviado.', 'आपका ऑर्डर भेज दिया गया है।'],
    ['The delivery is delayed by {n} days.', 'Die Lieferung verzögert sich um {n} Tage.', 'La entrega se retrasa {n} días.', 'La livraison est retardée de {n} jours.', 'La consegna è in ritardo di {n} giorni.', 'A entrega está atrasada {n} dias.', 'डिलीवरी में {n} दिनों की देरी है।'],
    ['The delivery arrived {n} days late.', 'Die Lieferung kam {n} Tage zu spät an.', 'La entrega llegó con {n} días de retraso.', 'La livraison est arrivée avec {n} jours de retard.', 'La consegna è arrivata con {n} giorni di ritardo.', 'A entrega chegou com {n} dias de atraso.', 'डिलीवरी {n} दिन देर से पहुँची।'],
    ['The delivery will arrive on {d}.', 'Die Lieferung kommt am {d} an.', 'La entrega llegará el {d}.', 'La livraison arrivera le {d}.', 'La consegna arriverà il {d}.', 'A entrega chegará em {d}.', 'डिलीवरी {d} को पहुँचेगी।'],
    ['The goods arrived damaged.', 'Die Ware kam beschädigt an.', 'La mercancía llegó dañada.', 'La marchandise est arrivée endommagée.', 'La merce è arrivata danneggiata.', 'A mercadoria chegou danificada.', 'सामान क्षतिग्रस्त पहुँचा।'],
    ['We look forward to hearing from you.', 'Wir freuen uns auf Ihre Antwort.', 'Quedamos a la espera de su respuesta.', 'Dans l\'attente de votre réponse.', 'Restiamo in attesa di una vostra risposta.', 'Aguardamos o seu retorno.', 'हम आपके उत्तर की प्रतीक्षा में हैं।'],
    ['Please let us know if you have any questions.', 'Bitte melden Sie sich, wenn Sie Fragen haben.', 'Si tiene alguna pregunta, no dude en decírnoslo.', 'N\'hésitez pas à nous contacter si vous avez des questions.', 'Per qualsiasi domanda, non esitate a contattarci.', 'Se tiver alguma dúvida, entre em contato conosco.', 'यदि आपके कोई प्रश्न हों तो कृपया हमें बताएँ।'],
    ['Could you please confirm the delivery date?', 'Könnten Sie bitte den Liefertermin bestätigen?', '¿Podría confirmar la fecha de entrega, por favor?', 'Pourriez-vous confirmer la date de livraison, s\'il vous plaît ?', 'Potreste confermare la data di consegna?', 'Poderia confirmar a data de entrega, por favor?', 'क्या आप कृपया डिलीवरी की तारीख की पुष्टि कर सकते हैं?'],
    ['Where is my order?', 'Wo ist meine Bestellung?', '¿Dónde está mi pedido?', 'Où est ma commande ?', 'Dov\'è il mio ordine?', 'Onde está o meu pedido?', 'मेरा ऑर्डर कहाँ है?'],
    ['When will my order arrive?', 'Wann kommt meine Bestellung an?', '¿Cuándo llegará mi pedido?', 'Quand ma commande arrivera-t-elle ?', 'Quando arriverà il mio ordine?', 'Quando o meu pedido vai chegar?', 'मेरा ऑर्डर कब आएगा?'],
    ['The total amount is {n} euros.', 'Der Gesamtbetrag beträgt {n} Euro.', 'El importe total es de {n} euros.', 'Le montant total est de {n} euros.', 'L\'importo totale è di {n} euro.', 'O valor total é de {n} euros.', 'कुल राशि {n} यूरो है।'],
    ['We would like to order {n} pieces.', 'Wir möchten {n} Stück bestellen.', 'Nos gustaría pedir {n} unidades.', 'Nous souhaitons commander {n} pièces.', 'Vorremmo ordinare {n} pezzi.', 'Gostaríamos de encomendar {n} unidades.', 'हम {n} पीस ऑर्डर करना चाहते हैं।'],
    ['The meeting is on {d}.', 'Die Besprechung ist am {d}.', 'La reunión es el {d}.', 'La réunion a lieu le {d}.', 'La riunione è il {d}.', 'A reunião é em {d}.', 'बैठक {d} को है।'],
    ['The report is ready.', 'Der Bericht ist fertig.', 'El informe está listo.', 'Le rapport est prêt.', 'Il report è pronto.', 'O relatório está pronto.', 'रिपोर्ट तैयार है।'],
    ['The sales increased', 'Der Umsatz ist gestiegen', 'Las ventas aumentaron', 'Les ventes ont augmenté', 'Le vendite sono aumentate', 'As vendas aumentaram', 'बिक्री बढ़ गई'],
  ];
  const norm = s => low(s).replace(/[¿¡]/g, '').replace(/\s+([.,!?;:।])/g, '$1').replace(/[.!?।\s]+$/g, '').replace(/’/g, "'").replace(/\s+/g, ' ').trim(); const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // dates, weekdays and numbers inside of a sentence: "8 January 2027" -> "8. Januar 2027", "1,250.50" -> "1.250,50"
  const MONTHS = ['january february march april may june july august september october november december', 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember', 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre', 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre', 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre', 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro', 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर'].map(t => t.split(' '));
  const DAYS = ['monday tuesday wednesday thursday friday saturday sunday', 'Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag', 'lunes martes miércoles jueves viernes sábado domingo', 'lundi mardi mercredi jeudi vendredi samedi dimanche', 'lunedì martedì mercoledì giovedì venerdì sabato domenica', 'segunda-feira terça-feira quarta-feira quinta-feira sexta-feira sábado domingo', 'सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार रविवार'].map(t => t.split(' '));
  const NWORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60, ninety: 90 };
  const numIn = (t, a, b) => { if (NWORD[low(t)]) return String(NWORD[low(t)]); const en = x => x === 0 || x === 6; if (en(a) === en(b)) return t; const s = en(a) ? t.replace(/,(?=\d{3})/g, '\u0001').replace(/\./g, ',') : t.replace(/[.\u00a0 ](?=\d{3})/g, '\u0001').replace(/,/g, '.'); return s.replace(/\u0001/g, en(b) ? ',' : b === 3 ? '\u00a0' : '.'); };
  const dateIn = (t, a, b) => { const w = DAYS[a].findIndex(d => low(d) === low(t.trim())); if (w >= 0) return b ? DAYS[b][w] : L.cap(DAYS[0][w]); const m = a === 0 ? /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/i.exec(t.trim()) : null; const n = m ? [0, m[2], m[1], m[3]] : /^(\d{1,2})(?:\.|st|nd|rd|th)? (?:de |of )?([^\s\d]+)(?: (?:de )?(\d{4}))?$/i.exec(t.trim()); const k = n ? MONTHS[a].findIndex(x => low(x) === low(n[2])) : -1; if (k < 0) return t; const mo = b ? MONTHS[b][k] : L.cap(MONTHS[0][k]); const y = n[3]; return b === 1 ? `${n[1]}. ${mo}${y ? ` ${y}` : ''}` : b === 2 || b === 5 ? `${n[1]} de ${mo}${y ? ` de ${y}` : ''}` : `${n[1]} ${mo}${y ? ` ${y}` : ''}`; };
  const WHOLE = LN.map(() => new Map()); const TPL = []; S.forEach((r, i) => r.forEach((t, j) => { if (!t) return; if (/\{[pcnd]\}/.test(t)) { const keys = [...t.matchAll(/\{([pcnd])\}/g)].map(m => m[1]); TPL.push({ i, j, keys, re: new RegExp('^' + esc(norm(t)).replace(/\\\{([pcnd])\\\}/g, (a, k) => k === 'n' ? '(\\d[\\d.,]*|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|fifteen|twenty|thirty|forty|sixty|ninety)' : k === 'd' ? '(.{2,30}?)' : '(.{2,60}?)') + '$', 'i') }); } else if (!WHOLE[j].has(norm(t))) WHOLE[j].set(norm(t), i); }));

  /* ---------- dictionary: English | German | Spanish | French | Italian | Portuguese | Hindi.
     Nouns start with the gender (German r e s = der die das, others m f), German plurals follow a slash, French or irregular feminine forms too ---------- */
  const D = `
n customer|r Kunde/Kunden|m cliente|m client|m cliente|m cliente|ग्राहक
n supplier|r Lieferant/Lieferanten|m proveedor|m fournisseur|m fornitore|m fornecedor|आपूर्तिकर्ता
n invoice|e Rechnung/Rechnungen|f factura|f facture|f fattura|f fatura|चालान
n bill|e Rechnung/Rechnungen|f factura|f facture|m conto|f conta|बिल
n order|e Bestellung/Bestellungen|m pedido|f commande|m ordine|m pedido|ऑर्डर
n delivery|e Lieferung/Lieferungen|f entrega|f livraison|f consegna|f entrega|डिलीवरी
n payment|e Zahlung/Zahlungen|m pago|m paiement|m pagamento|m pagamento|भुगतान
n price|r Preis/Preise|m precio|m prix|m prezzo|m preço|कीमत
n cost|e Kosten/Kosten|m costo|m coût|m costo|m custo|लागत
n product|s Produkt/Produkte|m producto|m produit|m prodotto|m produto|उत्पाद
n quality|e Qualität/Qualitäten|f calidad|f qualité|f qualità|f qualidade|गुणवत्ता
n service|r Service/Services|m servicio|m service|m servizio|m serviço|सेवा
n company|s Unternehmen/Unternehmen|f empresa|f entreprise|f azienda|f empresa|कंपनी
n contract|r Vertrag/Verträge|m contrato|m contrat|m contratto|m contrato|अनुबंध
n money|s Geld/Gelder|m dinero|m argent|m denaro|m dinheiro|पैसा
n bank|e Bank/Banken|m banco|f banque|f banca|m banco|बैंक
n account|s Konto/Konten|f cuenta|m compte|m conto|f conta|खाता
n report|r Bericht/Berichte|m informe|m rapport|m rapporto|m relatório|रिपोर्ट
n data|p Daten/Daten|p datos|q données|p dati|p dados|डेटा
n table|e Tabelle/Tabellen|f tabla|f table|f tabella|f tabela|तालिका
n question|e Frage/Fragen|f pregunta|f question|f domanda|f pergunta|प्रश्न
n answer|e Antwort/Antworten|f respuesta|f réponse|f risposta|f resposta|उत्तर
n problem|s Problem/Probleme|m problema|m problème|m problema|m problema|समस्या
n error|r Fehler/Fehler|m error|f erreur|m errore|m erro|त्रुटि
n team|s Team/Teams|m equipo|f équipe|f squadra|f equipe|टीम
n employee|r Mitarbeiter/Mitarbeiter|m empleado|m employé|m dipendente|m funcionário|कर्मचारी
n manager|r Manager/Manager|m gerente|m responsable|m responsabile|m gerente|प्रबंधक
n meeting|e Besprechung/Besprechungen|f reunión|f réunion|f riunione|f reunião|बैठक
n day|r Tag/Tage|m día|m jour|m giorno|m dia|दिन
n week|e Woche/Wochen|f semana|f semaine|f settimana|f semana|सप्ताह
n month|r Monat/Monate|m mes|m mois|m mese|m mês|महीना
n year|s Jahr/Jahre|m año|m an|m anno|m ano|साल
n hour|e Stunde/Stunden|f hora|f heure|f ora|f hora|घंटा
n minute|e Minute/Minuten|m minuto|f minute|m minuto|m minuto|मिनट
n time|e Zeit/Zeiten|m tiempo|m temps|m tempo|m tempo|समय
n today|x heute|x hoy|x aujourd'hui|x oggi|x hoje|आज
n tomorrow|x morgen|x mañana|x demain|x domani|x amanhã|कल
n yesterday|x gestern|x ayer|x hier|x ieri|x ontem|कल
n house|s Haus/Häuser|f casa|f maison|f casa|f casa|घर
n car|s Auto/Autos|m coche|f voiture|f macchina|m carro|कार
n book|s Buch/Bücher|m libro|m livre|m libro|m livro|किताब
n food|s Essen/Essen|f comida|f nourriture|m cibo|f comida|खाना
n water|s Wasser/Wasser|m agua|f eau|f acqua|f água|पानी
n coffee|r Kaffee/Kaffees|m café|m café|m caffè|m café|कॉफी
n cookie|r Keks/Kekse|f galleta|m biscuit|m biscotto|m biscoito|कुकी
n cake|r Kuchen/Kuchen|m pastel|m gâteau|f torta|m bolo|केक
n shop|r Laden/Läden|f tienda|f boutique|m negozio|f loja|दुकान
n store|r Laden/Läden|f tienda|m magasin|m negozio|f loja|दुकान
n box|e Schachtel/Schachteln|f caja|f boîte|f scatola|f caixa|डिब्बा
n package|s Paket/Pakete|m paquete|m colis|m pacco|m pacote|पैकेज
n taste|r Geschmack/Geschmäcker|m sabor|m goût|m sapore|m sabor|स्वाद
n people|p Leute|f gente|p gens|f gente|f pessoas|लोग
n person|e Person/Personen|f persona|f personne|f persona|f pessoa|व्यक्ति
n man|r Mann/Männer|m hombre|m homme|m uomo|m homem|आदमी
n woman|e Frau/Frauen|f mujer|f femme|f donna|f mulher|औरत
n child|s Kind/Kinder|m niño|m enfant|m bambino|f criança|बच्चा
n children|p Kinder|p niños|p enfants|p bambini|p crianças|बच्चे
n friend|r Freund/Freunde|m amigo|m ami|m amico|m amigo|दोस्त
n family|e Familie/Familien|f familia|f famille|f famiglia|f família|परिवार
n city|e Stadt/Städte|f ciudad|f ville|f città|f cidade|शहर
n country|s Land/Länder|m país|m pays|m paese|m país|देश
n world|e Welt/Welten|m mundo|m monde|m mondo|m mundo|दुनिया
n life|s Leben/Leben|f vida|f vie|f vita|f vida|जीवन
n work|e Arbeit/Arbeiten|m trabajo|m travail|m lavoro|m trabalho|काम
n job|r Job/Jobs|m trabajo|m travail|m lavoro|m trabalho|काम
n office|s Büro/Büros|f oficina|m bureau|m ufficio|m escritório|कार्यालय
n computer|r Computer/Computer|m ordenador|m ordinateur|m computer|m computador|कंप्यूटर
n phone|s Telefon/Telefone|m teléfono|m téléphone|m telefono|m telefone|फोन
n screen|r Bildschirm/Bildschirme|f pantalla|m écran|m schermo|f tela|स्क्रीन
n battery|r Akku/Akkus|f batería|f batterie|f batteria|f bateria|बैटरी
n software|e Software/Software|m software|m logiciel|m software|m software|सॉफ्टवेयर
n machine|e Maschine/Maschinen|f máquina|f machine|f macchina|f máquina|मशीन
n factory|e Fabrik/Fabriken|f fábrica|f usine|f fabbrica|f fábrica|कारखाना
n warehouse|s Lager/Lager|m almacén|m entrepôt|m magazzino|m armazém|गोदाम
n part|s Teil/Teile|f pieza|f pièce|m pezzo|f peça|भाग
n truck|r Lkw/Lkws|m camión|m camion|m camion|m caminhão|ट्रक
n driver|r Fahrer/Fahrer|m conductor|m chauffeur|m autista|m motorista|चालक
n discount|r Rabatt/Rabatte|m descuento|f remise|m sconto|m desconto|छूट
n offer|s Angebot/Angebote|f oferta|f offre|f offerta|f oferta|प्रस्ताव
n budget|s Budget/Budgets|m presupuesto|m budget|m budget|m orçamento|बजट
n revenue|r Umsatz/Umsätze|m ingresos|m chiffre d'affaires|m fatturato|f receita|राजस्व
n profit|r Gewinn/Gewinne|m beneficio|m bénéfice|m profitto|m lucro|लाभ
n tax|e Steuer/Steuern|m impuesto|m impôt|f tassa|m imposto|कर
n amount|r Betrag/Beträge|m importe|m montant|m importo|m valor|राशि
n number|e Nummer/Nummern|m número|m numéro|m numero|m número|संख्या
n name|r Name/Namen|m nombre|m nom|m nome|m nome|नाम
n address|e Adresse/Adressen|f dirección|f adresse|m indirizzo|m endereço|पता
n letter|r Brief/Briefe|f carta|f lettre|f lettera|f carta|पत्र
n document|s Dokument/Dokumente|m documento|m document|m documento|m documento|दस्तावेज़
n file|e Datei/Dateien|m archivo|m fichier|m file|m arquivo|फ़ाइल
n system|s System/Systeme|m sistema|m système|m sistema|m sistema|प्रणाली
n project|s Projekt/Projekte|m proyecto|m projet|m progetto|m projeto|परियोजना
n plan|r Plan/Pläne|m plan|m plan|m piano|m plano|योजना
n idea|e Idee/Ideen|f idea|f idée|f idea|f ideia|विचार
n help|e Hilfe/Hilfen|f ayuda|f aide|m aiuto|f ajuda|मदद
n support|r Support/Supports|m soporte|m support|m supporto|m suporte|सहायता
n hotel|s Hotel/Hotels|m hotel|m hôtel|m hotel|m hotel|होटल
n room|s Zimmer/Zimmer|f habitación|f chambre|f camera|m quarto|कमरा
n flight|r Flug/Flüge|m vuelo|m vol|m volo|m voo|उड़ान
n trip|e Reise/Reisen|m viaje|m voyage|m viaggio|f viagem|यात्रा
n weather|s Wetter/Wetter|m clima|m temps|m tempo|m tempo|मौसम
n morning|r Morgen/Morgen|f mañana|m matin|f mattina|f manhã|सुबह
n night|e Nacht/Nächte|f noche|f nuit|f notte|f noite|रात
n door|e Tür/Türen|f puerta|f porte|f porta|f porta|दरवाज़ा
n dog|r Hund/Hunde|m perro|m chien|m cane|m cachorro|कुत्ता
n cat|e Katze/Katzen|m gato|m chat|m gatto|m gato|बिल्ली
n school|e Schule/Schulen|f escuela|f école|f scuola|f escola|स्कूल
n language|e Sprache/Sprachen|m idioma|f langue|f lingua|f língua|भाषा
n review|e Bewertung/Bewertungen|f reseña|m avis|f recensione|f avaliação|समीक्षा
n complaint|e Beschwerde/Beschwerden|f queja|f réclamation|m reclamo|f reclamação|शिकायत
n refund|e Rückerstattung/Rückerstattungen|m reembolso|m remboursement|m rimborso|m reembolso|धनवापसी
n sale|r Verkauf/Verkäufe|f venta|f vente|f vendita|f venda|बिक्री
n market|r Markt/Märkte|m mercado|m marché|m mercato|m mercado|बाज़ार
n color|e Farbe/Farben|m color|f couleur|m colore|f cor|रंग
n size|e Größe/Größen|m tamaño|f taille|f taglia|m tamanho|आकार
n material|s Material/Materialien|m material|m matériau|m materiale|m material|सामग्री
n cash|s Bargeld/Bargeld|m efectivo|m argent liquide|m contante|m dinheiro|नकद
n forecast|e Prognose/Prognosen|m pronóstico|f prévision|f previsione|f previsão|पूर्वानुमान
a good|gut|bueno|bon/bonne|buono|bom/boa|अच्छा
a great|großartig|excelente|excellent|ottimo|ótimo|बहुत बढ़िया
a excellent|ausgezeichnet|excelente|excellent|eccellente|excelente|उत्कृष्ट
a bad|schlecht|malo|mauvais|cattivo|ruim|बुरा
a new|neu|nuevo|nouveau/nouvelle|nuovo|novo|नया
a old|alt|viejo|vieux/vieille|vecchio|velho|पुराना
a big|groß|grande|grand|grande|grande|बड़ा
a large|groß|grande|grand|grande|grande|बड़ा
a small|klein|pequeño|petit|piccolo|pequeno|छोटा
a fast|schnell|rápido|rapide|veloce|rápido|तेज़
a quick|schnell|rápido|rapide|veloce|rápido|तेज़
a slow|langsam|lento|lent|lento|lento|धीमा
a late|spät|tarde|en retard|in ritardo|atrasado|देर
a early|früh|temprano|tôt|presto|cedo|जल्दी
a expensive|teuer|caro|cher/chère|caro|caro|महंगा
a cheap|günstig|barato|bon marché|economico|barato|सस्ता
a friendly|freundlich|amable|aimable|gentile|simpático|मिलनसार
a nice|schön|bonito|beau/belle|bello|bonito|अच्छा
a beautiful|schön|hermoso|beau/belle|bello|bonito|सुंदर
a wrong|falsch|equivocado|faux/fausse|sbagliato|errado|गलत
a correct|richtig|correcto|correct|corretto|correto|सही
a right|richtig|correcto|correct|giusto|certo|सही
a broken|kaputt|roto|cassé|rotto|quebrado|टूटा हुआ
a damaged|beschädigt|dañado|endommagé|danneggiato|danificado|क्षतिग्रस्त
a clean|sauber|limpio|propre|pulito|limpo|साफ
a dirty|schmutzig|sucio|sale|sporco|sujo|गंदा
a cold|kalt|frío|froid|freddo|frio|ठंडा
a warm|warm|caliente|chaud|caldo|quente|गरम
a hot|heiß|caliente|chaud|caldo|quente|गरम
a fresh|frisch|fresco|frais/fraîche|fresco|fresco|ताज़ा
a happy|glücklich|feliz|heureux/heureuse|felice|feliz|खुश
a satisfied|zufrieden|satisfecho|satisfait|soddisfatto|satisfeito|संतुष्ट
a unhappy|unzufrieden|insatisfecho|mécontent|scontento|insatisfeito|नाखुश
a disappointed|enttäuscht|decepcionado|déçu|deluso|decepcionado|निराश
a important|wichtig|importante|important|importante|importante|महत्वपूर्ण
a easy|einfach|fácil|facile|facile|fácil|आसान
a simple|einfach|sencillo|simple|semplice|simples|सरल
a difficult|schwierig|difícil|difficile|difficile|difícil|कठिन
a open|offen|abierto|ouvert|aperto|aberto|खुला
a closed|geschlossen|cerrado|fermé|chiuso|fechado|बंद
a ready|bereit|listo|prêt|pronto|pronto|तैयार
a high|hoch|alto|haut|alto|alto|ऊँचा
a low|niedrig|bajo|bas/basse|basso|baixo|कम
a complete|vollständig|completo|complet/complète|completo|completo|पूरा
a missing|fehlend|que falta|manquant|mancante|em falta|गायब
a first|erste|primero|premier/première|primo|primeiro|पहला
a last|letzte|último|dernier/dernière|ultimo|último|पिछला
a next|nächste|próximo|prochain|prossimo|próximo|अगला
a free|kostenlos|gratis|gratuit|gratuito|grátis|मुफ्त
a delicious|köstlich|delicioso|délicieux/délicieuse|delizioso|delicioso|स्वादिष्ट
a sweet|süß|dulce|sucré|dolce|doce|मीठा
a professional|professionell|profesional|professionnel/professionnelle|professionale|profissional|पेशेवर
a overdue|überfällig|vencido|en retard|scaduto|vencido|अतिदेय
v is|ist|es|est|è|é|है
v are|sind|son|sont|sono|são|हैं
v was|war|fue|était|era|foi|था
v were|waren|fueron|étaient|erano|foram|थे
v has|hat|tiene|a|ha|tem|के पास है
v have|haben|tenemos|avons|abbiamo|temos|के पास है
v had|hatte|tenía|avait|aveva|tinha|था
v arrived|kam an|llegó|est arrivé|è arrivato|chegou|पहुँचा
v works|funktioniert|funciona|fonctionne|funziona|funciona|काम करता है
v work|funktionieren|funcionan|fonctionnent|funzionano|funcionam|काम करते हैं
v like|mag|gusta|aime|piace|gosto|पसंद करता हूँ
v love|liebe|encanta|adore|adoro|adoro|प्यार करता हूँ
v need|brauche|necesito|ai besoin de|ho bisogno di|preciso de|चाहिए
v needs|braucht|necesita|a besoin de|ha bisogno di|precisa de|चाहिए
v want|will|quiero|veux|voglio|quero|चाहता हूँ
v wants|will|quiere|veut|vuole|quer|चाहता है
v send|senden|enviar|envoyer|inviare|enviar|भेजें
v sent|schickte|envió|a envoyé|ha inviato|enviou|भेजा
v pay|zahlen|pagar|payer|pagare|pagar|भुगतान करें
v paid|bezahlt|pagado|payé|pagato|pago|भुगतान किया
v buy|kaufen|comprar|acheter|comprare|comprar|खरीदें
v bought|kaufte|compró|a acheté|ha comprato|comprou|खरीदा
v ordered|bestellte|pidió|a commandé|ha ordinato|pediu|मंगाया
v received|erhielt|recibió|a reçu|ha ricevuto|recebeu|मिला
v delivered|geliefert|entregado|livré|consegnato|entregue|पहुँचाया
v increased|stieg|aumentó|a augmenté|è aumentato|aumentou|बढ़ा
v decreased|sank|disminuyó|a diminué|è diminuito|diminuiu|घटा
v fell|fiel|cayó|a baissé|è sceso|caiu|गिरा
v shows|zeigt|muestra|montre|mostra|mostra|दिखाता है
v must|muss|debe|doit|deve|deve|चाहिए
v can|kann|puede|peut|può|pode|सकता है
v will|wird|va a|va|sarà|vai|होगा
v help|helfen|ayudar|aider|aiutare|ajudar|मदद करें
v wait|warten|esperar|attendre|aspettare|esperar|प्रतीक्षा करें
v waited|wartete|esperó|a attendu|ha aspettato|esperou|इंतज़ार किया
v answer|antworten|responder|répondre|rispondere|responder|उत्तर दें
v check|prüfen|comprobar|vérifier|controllare|verificar|जाँचें
v open|öffnen|abrir|ouvrir|aprire|abrir|खोलें
v stopped|stoppte|paró|a arrêté|ha fermato|parou|रुका
v recommend|empfehle|recomiendo|recommande|consiglio|recomendo|सिफारिश करता हूँ
v said|sagte|dijo|a dit|ha detto|disse|कहा
v said sorry|entschuldigte sich|se disculpó|s'est excusé|si è scusato|pediu desculpas|माफी मांगी
v learn|lernen|aprender|apprendre|imparare|aprender|सीखें
v thank|danke|agradezco|remercie|ringrazio|agradeço|धन्यवाद
o and|und|y|et|e|e|और
o or|oder|o|ou|o|ou|या
o but|aber|pero|mais|ma|mas|लेकिन
o not|nicht|no|ne pas|non|não|नहीं
o no|kein|ningún|aucun|nessun|nenhum|कोई नहीं
o very|sehr|muy|très|molto|muito|बहुत
o too|zu|demasiado|trop|troppo|demais|बहुत ज़्यादा
o also|auch|también|aussi|anche|também|भी
o with|mit|con|avec|con|com|के साथ
o without|ohne|sin|sans|senza|sem|के बिना
o for|für|para|pour|per|para|के लिए
o from|von|de|de|da|de|से
o of|von|de|de|di|de|का
o in|in|en|dans|in|em|में
o on|am|en|le|su|em|पर
o at|bei|en|à|a|em|पर
o to|zu|a|à|a|para|को
o by|von|por|par|da|por|द्वारा
o after|nach|después de|après|dopo|depois de|के बाद
o before|vor|antes de|avant|prima di|antes de|से पहले
o since|seit|desde|depuis|da|desde|से
o until|bis|hasta|jusqu'à|fino a|até|तक
o because|weil|porque|parce que|perché|porque|क्योंकि
o if|wenn|si|si|se|se|अगर
o when|wann|cuándo|quand|quando|quando|कब
o where|wo|dónde|où|dove|onde|कहाँ
o what|was|qué|quoi|che cosa|o que|क्या
o who|wer|quién|qui|chi|quem|कौन
o why|warum|por qué|pourquoi|perché|por que|क्यों
o how|wie|cómo|comment|come|como|कैसे
o here|hier|aquí|ici|qui|aqui|यहाँ
o there|dort|allí|là|lì|lá|वहाँ
o now|jetzt|ahora|maintenant|adesso|agora|अभी
o again|wieder|otra vez|encore|di nuovo|de novo|फिर से
o still|noch|todavía|encore|ancora|ainda|अभी भी
o always|immer|siempre|toujours|sempre|sempre|हमेशा
o never|nie|nunca|jamais|mai|nunca|कभी नहीं
o more|mehr|más|plus|più|mais|अधिक
o less|weniger|menos|moins|meno|menos|कम
o all|alle|todos|tous|tutti|todos|सभी
o everything|alles|todo|tout|tutto|tudo|सब कुछ
o nothing|nichts|nada|rien|niente|nada|कुछ नहीं
o nobody|niemand|nadie|personne|nessuno|ninguém|कोई नहीं
o I|ich|yo|je|io|eu|मैं
o you|Sie|usted|vous|Lei|você|आप
o he|er|él|il|lui|ele|वह
o she|sie|ella|elle|lei|ela|वह
o it|es|lo|il|esso|ele|यह
o we|wir|nosotros|nous|noi|nós|हम
o they|sie|ellos|ils|loro|eles|वे
o me|mich|mí|moi|me|mim|मुझे
o us|uns|nosotros|nous|noi|nós|हमें
o one|ein|uno|un|uno|um|एक
o two|zwei|dos|deux|due|dois|दो
o three|drei|tres|trois|tre|três|तीन
o four|vier|cuatro|quatre|quattro|quatro|चार
o five|fünf|cinco|cinq|cinque|cinco|पाँच
o ten|zehn|diez|dix|dieci|dez|दस
o percent|Prozent|por ciento|pour cent|per cento|por cento|प्रतिशत
o January|Januar|enero|janvier|gennaio|janeiro|जनवरी
o February|Februar|febrero|février|febbraio|fevereiro|फ़रवरी
o March|März|marzo|mars|marzo|março|मार्च
o October|Oktober|octubre|octobre|ottobre|outubro|अक्टूबर
o December|Dezember|diciembre|décembre|dicembre|dezembro|दिसंबर
o Monday|Montag|lunes|lundi|lunedì|segunda-feira|सोमवार
o Tuesday|Dienstag|martes|mardi|martedì|terça-feira|मंगलवार
o Wednesday|Mittwoch|miércoles|mercredi|mercoledì|quarta-feira|बुधवार
o Thursday|Donnerstag|jueves|jeudi|giovedì|quinta-feira|गुरुवार
o Friday|Freitag|viernes|vendredi|venerdì|sexta-feira|शुक्रवार
o Saturday|Samstag|sábado|samedi|sabato|sábado|शनिवार
o Sunday|Sonntag|domingo|dimanche|domenica|domingo|रविवार
n notebook|s Notebook/Notebooks|m notebook|m notebook|m notebook|m notebook|नोटबुक
n cell|e Zelle/Zellen|f celda|f cellule|f cella|f célula|सेल
n query|e Abfrage/Abfragen|f consulta|f requête|f query|f consulta|क्वेरी
n column|e Spalte/Spalten|f columna|f colonne|f colonna|f coluna|कॉलम
n row|e Zeile/Zeilen|f fila|f ligne|f riga|f linha|पंक्ति
n chart|s Diagramm/Diagramme|m gráfico|m graphique|m grafico|m gráfico|चार्ट
n graph|s Diagramm/Diagramme|m gráfico|m graphique|m grafico|m gráfico|ग्राफ़
n visualization|e Visualisierung/Visualisierungen|f visualización|f visualisation|f visualizzazione|f visualização|विज़ुअलाइज़ेशन
n model|s Modell/Modelle|m modelo|m modèle|m modello|m modelo|मॉडल
n dataset|r Datensatz/Datensätze|m conjunto de datos|m jeu de données|m set di dati|m conjunto de dados|डेटासेट
n step|r Schritt/Schritte|m paso|f étape|m passaggio|f etapa|चरण
n overview|r Überblick/Überblicke|m resumen general|m aperçu|f panoramica|f visão geral|अवलोकन
n summary|e Zusammenfassung/Zusammenfassungen|m resumen|m résumé|m riepilogo|m resumo|सारांश
n introduction|e Einleitung/Einleitungen|f introducción|f introduction|f introduzione|f introdução|परिचय
n conclusion|s Fazit/Fazits|f conclusión|f conclusion|f conclusione|f conclusão|निष्कर्ष
n result|s Ergebnis/Ergebnisse|m resultado|m résultat|m risultato|m resultado|परिणाम
n analysis|e Analyse/Analysen|m análisis|f analyse|f analisi|f análise|विश्लेषण
n value|r Wert/Werte|m valor|f valeur|m valore|m valor|मान
n average|r Durchschnitt/Durchschnitte|m promedio|f moyenne|f media|f média|औसत
n total|e Summe/Summen|m total|m total|m totale|m total|कुल
n sum|e Summe/Summen|f suma|f somme|f somma|f soma|योग
n experiment|s Experiment/Experimente|m experimento|f expérience|m esperimento|m experimento|प्रयोग
n fare|r Fahrpreis/Fahrpreise|f tarifa|m tarif|f tariffa|f tarifa|किराया
n distance|e Strecke/Strecken|f distancia|f distance|f distanza|f distância|दूरी
n bakery|e Bäckerei/Bäckereien|f panadería|f boulangerie|f panetteria|f padaria|बेकरी
n region|e Region/Regionen|f región|f région|f regione|f região|क्षेत्र
n category|e Kategorie/Kategorien|f categoría|f catégorie|f categoria|f categoria|श्रेणी
n trend|r Trend/Trends|f tendencia|f tendance|f tendenza|f tendência|रुझान
n catalog|r Katalog/Kataloge|m catálogo|m catalogue|m catalogo|m catálogo|कैटलॉग
n schema|s Schema/Schemas|m esquema|m schéma|m schema|m esquema|स्कीमा
n feature|s Merkmal/Merkmale|f característica|f caractéristique|f caratteristica|f característica|फ़ीचर
n metric|e Kennzahl/Kennzahlen|f métrica|m indicateur|f metrica|f métrica|मीट्रिक
n pipeline|e Pipeline/Pipelines|m pipeline|m pipeline|f pipeline|m pipeline|पाइपलाइन
n section|r Abschnitt/Abschnitte|f sección|f section|f sezione|f seção|अनुभाग
n insight|e Erkenntnis/Erkenntnisse|m hallazgo|m enseignement|f informazione|f descoberta|जानकारी
n figure|e Zahl/Zahlen|f cifra|m chiffre|f cifra|m número|आँकड़ा
n key figure|e Kennzahl/Kennzahlen|m indicador|m indicateur|m indicatore|m indicador|मुख्य आँकड़ा
n sales|p Verkäufe/Verkäufe|q ventas|q ventes|q vendite|q vendas|बिक्री
n quarter|s Quartal/Quartale|m trimestre|m trimestre|m trimestre|m trimestre|तिमाही
n source|e Quelle/Quellen|f fuente|f source|f fonte|f fonte|स्रोत
n target|s Ziel/Ziele|m objetivo|f cible|m obiettivo|m alvo|लक्ष्य
n goal|s Ziel/Ziele|m objetivo|m objectif|m obiettivo|m objetivo|लक्ष्य
n purpose|r Zweck/Zwecke|m propósito|m but|m scopo|m propósito|उद्देश्य
n parameter|r Parameter/Parameter|m parámetro|m paramètre|m parametro|m parâmetro|पैरामीटर
n variable|e Variable/Variablen|f variable|f variable|f variabile|f variável|चर
n function|e Funktion/Funktionen|f función|f fonction|f funzione|f função|फ़ंक्शन
n library|e Bibliothek/Bibliotheken|f biblioteca|f bibliothèque|f libreria|f biblioteca|लाइब्रेरी
n code|r Code/Codes|m código|m code|m codice|m código|कोड
n script|s Skript/Skripte|m script|m script|m script|m script|स्क्रिप्ट
n comparison|r Vergleich/Vergleiche|f comparación|f comparaison|m confronto|f comparação|तुलना
n distribution|e Verteilung/Verteilungen|f distribución|f distribution|f distribuzione|f distribuição|वितरण
n cluster|r Cluster/Cluster|m clúster|m cluster|m cluster|m cluster|क्लस्टर
n group|e Gruppe/Gruppen|m grupo|m groupe|m gruppo|m grupo|समूह
n accuracy|e Genauigkeit/Genauigkeiten|f precisión|f précision|f accuratezza|f precisão|सटीकता
n test|r Test/Tests|f prueba|m test|m test|m teste|परीक्षण
n prediction|e Vorhersage/Vorhersagen|f predicción|f prédiction|f previsione|f previsão|पूर्वानुमान
n cash flow|r Cashflow/Cashflows|m flujo de caja|m flux de trésorerie|m flusso di cassa|m fluxo de caixa|नकदी प्रवाह
n company code|r Buchungskreis/Buchungskreise|f sociedad|f société|f società|f empresa|कंपनी कोड
n sentiment|e Stimmung/Stimmungen|m sentimiento|m sentiment|m sentiment|m sentimento|भावना
n topic|s Thema/Themen|m tema|m sujet|m argomento|m tema|विषय
n duplicate|s Duplikat/Duplikate|m duplicado|m doublon|m duplicato|f duplicata|डुप्लिकेट
n setup|e Einrichtung/Einrichtungen|f configuración|f configuration|f configurazione|f configuração|सेटअप
n configuration|e Konfiguration/Konfigurationen|f configuración|f configuration|f configurazione|f configuração|कॉन्फ़िगरेशन
n requirement|e Anforderung/Anforderungen|m requisito|f exigence|m requisito|m requisito|आवश्यकता
n prerequisite|e Voraussetzung/Voraussetzungen|m requisito previo|m prérequis|m prerequisito|m pré-requisito|पूर्वापेक्षा
n description|e Beschreibung/Beschreibungen|f descripción|f description|f descrizione|f descrição|विवरण
n note|r Hinweis/Hinweise|f nota|f remarque|f nota|f nota|नोट
n example|s Beispiel/Beispiele|m ejemplo|m exemple|m esempio|m exemplo|उदाहरण
n list|e Liste/Listen|f lista|f liste|m elenco|f lista|सूची
n user|r Benutzer/Benutzer|m usuario|m utilisateur|m utente|m usuário|उपयोगकर्ता
n access|r Zugriff/Zugriffe|m acceso|m accès|m accesso|m acesso|पहुँच
n version|e Version/Versionen|f versión|f version|f versione|f versão|संस्करण
n folder|r Ordner/Ordner|f carpeta|m dossier|f cartella|f pasta|फ़ोल्डर
n search|e Suche/Suchen|f búsqueda|f recherche|f ricerca|f pesquisa|खोज
n message|e Nachricht/Nachrichten|m mensaje|m message|m messaggio|f mensagem|संदेश
n date|s Datum/Daten|f fecha|f date|f data|f data|तारीख
n period|r Zeitraum/Zeiträume|m período|f période|m periodo|m período|अवधि
n currency|e Währung/Währungen|f moneda|f devise|f valuta|f moeda|मुद्रा
n stock|r Bestand/Bestände|f existencia|m stock|f scorta|m estoque|स्टॉक
n sample|e Stichprobe/Stichproben|f muestra|m échantillon|m campione|f amostra|नमूना
n taxi trip|e Taxifahrt/Taxifahrten|m viaje en taxi|f course de taxi|f corsa in taxi|f corrida de táxi|टैक्सी यात्रा
n training|s Training/Trainings|m entrenamiento|m entraînement|m addestramento|m treinamento|प्रशिक्षण
n outlier|r Ausreißer/Ausreißer|m valor atípico|f valeur aberrante|m valore anomalo|m valor atípico|आउटलायर
a daily|täglich|diario|quotidien/quotidienne|giornaliero|diário|दैनिक
a weekly|wöchentlich|semanal|hebdomadaire|settimanale|semanal|साप्ताहिक
a monthly|monatlich|mensual|mensuel/mensuelle|mensile|mensal|मासिक
a yearly|jährlich|anual|annuel/annuelle|annuale|anual|वार्षिक
a average|durchschnittlich|medio|moyen/moyenne|medio|médio|औसत
a total|gesamt|total|total|totale|total|कुल
a different|verschieden|diferente|différent|diverso|diferente|अलग
a same|gleich|mismo|même|stesso|mesmo|समान
a raw|roh|bruto|brut|grezzo|bruto|कच्चा
a empty|leer|vacío|vide|vuoto|vazio|खाली
a unique|eindeutig|único|unique|unico|único|अद्वितीय
a duplicate|doppelt|duplicado|en double|duplicato|duplicado|डुप्लिकेट
a main|wichtigst|principal|principal|principale|principal|मुख्य
a additional|zusätzlich|adicional|supplémentaire|aggiuntivo|adicional|अतिरिक्त
a available|verfügbar|disponible|disponible|disponibile|disponível|उपलब्ध
a current|aktuell|actual|actuel/actuelle|attuale|atual|वर्तमान
a previous|vorherig|anterior|précédent|precedente|anterior|पिछला
a following|folgend|siguiente|suivant|seguente|seguinte|निम्नलिखित
a highest|höchst|más alto|le plus élevé/la plus élevée|più alto|mais alto|उच्चतम
a lowest|niedrigst|más bajo|le plus bas/la plus basse|più basso|mais baixo|न्यूनतम
a final|endgültig|final|final|finale|final|अंतिम
a short|kurz|corto|court|breve|curto|छोटा
a long|lang|largo|long/longue|lungo|longo|लंबा
a possible|möglich|posible|possible|possibile|possível|संभव
a necessary|notwendig|necesario|nécessaire|necessario|necessário|आवश्यक
a numeric|numerisch|numérico|numérique|numerico|numérico|संख्यात्मक
a predicted|vorhergesagt|previsto|prédit|previsto|previsto|अनुमानित
a actual|tatsächlich|real|réel/réelle|effettivo|real|वास्तविक
a second|zweite|segundo|deuxième|secondo|segundo|दूसरा
a third|dritte|tercero|troisième|terzo|terceiro|तीसरा
v contains|enthält|contiene|contient|contiene|contém|में शामिल है
v contain|enthalten|contienen|contiennent|contengono|contêm|में शामिल हैं
v loads|lädt|carga|charge|carica|carrega|लोड करता है
v cleans|bereinigt|limpia|nettoie|pulisce|limpa|साफ़ करता है
v trains|trainiert|entrena|entraîne|addestra|treina|प्रशिक्षित करता है
v registers|registriert|registra|enregistre|registra|registra|पंजीकृत करता है
v evaluates|bewertet|evalúa|évalue|valuta|avalia|मूल्यांकन करता है
v creates|erstellt|crea|crée|crea|cria|बनाता है
v calculates|berechnet|calcula|calcule|calcola|calcula|गणना करता है
v computes|berechnet|calcula|calcule|calcola|calcula|गणना करता है
v groups|gruppiert|agrupa|regroupe|raggruppa|agrupa|समूहित करता है
v filters|filtert|filtra|filtre|filtra|filtra|फ़िल्टर करता है
v joins|verbindet|une|joint|unisce|une|जोड़ता है
v saves|speichert|guarda|enregistre|salva|salva|सहेजता है
v writes|schreibt|escribe|écrit|scrive|escreve|लिखता है
v reads|liest|lee|lit|legge|lê|पढ़ता है
v compares|vergleicht|compara|compare|confronta|compara|तुलना करता है
v finds|findet|encuentra|trouve|trova|encontra|खोजता है
v explores|untersucht|explora|explore|esplora|explora|जाँच करता है
v predicts|prognostiziert|predice|prédit|prevede|prevê|अनुमान लगाता है
v uses|verwendet|usa|utilise|usa|usa|उपयोग करता है
v adds|ergänzt|añade|ajoute|aggiunge|adiciona|जोड़ता है
v removes|entfernt|elimina|supprime|rimuove|remove|हटाता है
v counts|zählt|cuenta|compte|conta|conta|गिनता है
v analyzes|analysiert|analiza|analyse|analizza|analisa|विश्लेषण करता है
v explains|erklärt|explica|explique|spiega|explica|समझाता है
v describes|beschreibt|describe|décrit|descrive|descreve|वर्णन करता है
v answers|beantwortet|responde|répond à|risponde a|responde|उत्तर देता है
v gives|gibt|da|donne|dà|dá|देता है
v draws|zeichnet|dibuja|dessine|disegna|desenha|बनाता है
a saved|gespeichert|guardado|enregistré|salvato|salvo/salva|सहेजा गया
a stored|gespeichert|almacenado|stocké|memorizzato|armazenado|संग्रहीत
a loaded|geladen|cargado|chargé|caricato|carregado|लोड किया गया
a created|erstellt|creado|créé|creato|criado|बनाया गया
a calculated|berechnet|calculado|calculé|calcolato|calculado|निकाला गया
a trained|trainiert|entrenado|entraîné|addestrato|treinado|प्रशिक्षित
a grouped|gruppiert|agrupado|regroupé|raggruppato|agrupado|समूहित
a shown|gezeigt|mostrado|affiché|mostrato|mostrado|दिखाया गया
a used|verwendet|usado|utilisé|usato|usado|उपयोग किया गया
a added|ergänzt|añadido|ajouté|aggiunto|adicionado|जोड़ा गया
a removed|entfernt|eliminado|supprimé|rimosso|removido|हटाया गया
a sorted|sortiert|ordenado|trié|ordinato|ordenado|क्रमबद्ध
a filtered|gefiltert|filtrado|filtré|filtrato|filtrado|फ़िल्टर किया गया
a registered|registriert|registrado|enregistré|registrato|registrado|पंजीकृत
a deployed|bereitgestellt|desplegado|déployé|distribuito|implantado|डिप्लॉय किया गया
a cleaned|bereinigt|limpiado|nettoyé|pulito|limpo/limpa|साफ़ किया गया
a based|basierend|basado|basé|basato|baseado|आधारित
a written|geschrieben|escrito|écrit|scritto|escrito|लिखा गया
v is missing|fehlt|falta|manque|manca|falta|गायब है
v are missing|fehlen|faltan|manquent|mancano|faltam|गायब हैं
v show|zeigen|muestran|montrent|mostrano|mostram|दिखाते हैं
v use|verwenden|usan|utilisent|usano|usam|उपयोग करते हैं
v see|sehen|ver|voir|vedere|ver|देखें
o then|dann|luego|ensuite|poi|depois|फिर
o next|danach|a continuación|ensuite|successivamente|em seguida|इसके बाद
o finally|schließlich|finalmente|enfin|infine|finalmente|अंत में
o each|jede|cada|chaque|ogni|cada|प्रत्येक
o every|jede|cada|chaque|ogni|cada|हर
o per|pro|por|par|per|por|प्रति
o between|zwischen|entre|entre|tra|entre|के बीच
o about|über|sobre|sur|su|sobre|के बारे में
o only|nur|solo|seulement|solo|apenas|केवल
o as|als|como|comme|come|como|के रूप में
o than|als|que|que|di|que|से
o both|beide|ambos|les deux|entrambi|ambos|दोनों
o some|einige|algunos|quelques|alcuni|alguns|कुछ
o many|viele|muchos|beaucoup de|molti|muitos|कई
o most|die meisten|la mayoría de|la plupart de|la maggior parte di|a maioria de|अधिकांश
o above|oben|arriba|ci-dessus|sopra|acima|ऊपर
o below|unten|abajo|ci-dessous|sotto|abaixo|नीचे
o which|welche|que|qui|che|que|जो`.trim().split('\n').map(l => { const k = l[0]; const p = l.slice(2).split('|'); return { k, en: p[0], f: p }; });
  const EN = new Map(); D.forEach(d => { const k = low(d.en); if (!EN.has(k)) EN.set(k, []); EN.get(k).push(d); });
  const form = (d, j) => { const x = d.f[j]; if (!x) return null; if (d.k === 'n' && j < 6) { const g = x[0], [s, p] = x.slice(2).split('/'); return g === 'q' ? { g: 'p', q: true, s, p } : { g, s, p }; } const [s, f] = x.split('/'); return { s, f }; };
  const plural = { es: s => /s$/.test(s) ? s : /[aeiouáéó]$/.test(s) ? s + 's' : /z$/.test(s) ? s.slice(0, -1) + 'ces' : /ón$/.test(s) ? s.slice(0, -2) + 'ones' : s + 'es', fr: s => /[sxz]$/.test(s) ? s : /(?:eau|eu)$/.test(s) ? s + 'x' : s + 's', it: s => /[àòùè]$|[^aeiou]$/.test(s) ? s : /a$/.test(s) ? s.slice(0, -1) + 'e' : /io$/.test(s) ? s.slice(0, -1) : s.slice(0, -1) + 'i', pt: s => /s$/.test(s) ? s : /ão$/.test(s) ? s.slice(0, -2) + 'ões' : /m$/.test(s) ? s.slice(0, -1) + 'ns' : /[rz]$/.test(s) ? s + 'es' : /l$/.test(s) ? s.slice(0, -1) + 'is' : s + 's' };
  const fem = (lng, f, g, pl) => { let s = f.s; if (g === 'f') s = f.f || (lng === 'fr' ? (/e$/.test(s) || / /.test(s) ? s : s + 'e') : s.replace(/o$/, 'a')); if (pl && /^l[ea] plus /.test(s)) s = s.replace(/^l[ea]/, 'les').replace(/\S+$/, plural.fr); else if (pl && (!/ /.test(s) || /^(?:más|più|mais) /.test(s))) s = s.replace(/\S+$/, plural[lng]); return s; };
  // foreign word → English word, for reading other languages (embeddings, classification, translation into English)
  const BACK = new Map(); const put = (w, e, j) => { const k = low(w).replace(/^(?:l'|d')/, ''); if (k.length > 1 && !BACK.has(j + k)) BACK.set(j + k, e); if (k.length > 2 && !BACK.has(k) && !EN.has(k)) BACK.set(k, e); };
  D.forEach(d => { for (let j = 1; j < 7; j++) { const f = form(d, j); if (!f) continue; const L2 = LN[j]; put(f.s, d.en, L2); if (f.p) put(f.p, d.en, L2); if (f.f) put(f.f, d.en, L2); if (plural[L2] && d.k !== 'o' && d.k !== 'v') { put(plural[L2](f.s), d.en, L2); if (d.k === 'a') { put(fem(L2, f, 'f'), d.en, L2); put(fem(L2, f, 'f', true), d.en, L2); } } if (L2 === 'de' && d.k === 'a') ['e', 'er', 'es', 'en', 'em'].forEach(x => put(f.s + x, d.en, L2)); } });
  'Lieferschein:delivery note,Lieferungen:deliveries,Preise:prices,Stück:piece,gestiegen:increase price,verpackt:packaging,Eilbestellung:order,livré:delivered,retard:late,téléphone:phone,fût:drum leak,fuyait:leak,sécurité:safety,certificat:quality certificate,contact:contact,motores:motor,dañados:damaged,embalaje:packaging,descuento:discount,duplicado:duplicate,crédito:credit,puntual:punctual delivery,Ankündigung:notice'.split(',').forEach(x => { const [a, b] = x.split(':'); BACK.set(low(a), b); });
  // German words of business questions that the dictionary above does not hold
  ('Mahnung:dunning letter,Mahnungen:dunning letters,Mahnverfahren:dunning procedure,Mietwagen:rental car,Reiserichtlinie:travel policy,Richtlinie:policy,Richtlinien:policies,Regel:rule,Regeln:rules,genehmigt:approves,genehmigen:approve,Genehmigung:approval,Freigabe:approval,Grenze:limit,Obergrenze:limit,Übernachtung:night,Übernachtungen:nights,Nacht:night,bekommt:gets,bekommen:get,erhält:gets,erhalten:get,Summe:total,Gesamtbetrag:total,Gesamtsumme:total,Beträge:amounts,fällig:due,Fälligkeit:due date,Fälligkeitsdatum:due date,überfällig:overdue,überfällige:overdue,offene:open,offenen:open,Zahlungsbedingungen:payment terms,Zahlungsziel:payment terms,Ansprechpartner:contact,Kontakt:contact,höchste:highest,höchsten:highest,niedrigste:lowest,niedrigsten:lowest,meisten:most,wenigsten:least,durchschnittliche:average,durchschnittlicher:average,durchschnittlichen:average,Durchschnitt:average,Reisekosten:travel expenses,Spesen:expenses,Kreditlimit:credit limit,Skonto:cash discount,Einkauf:procurement,Vertrieb:sales,Umsatz:revenue,Gewinn:profit,Verlust:loss,Bestand:stock,Lager:warehouse,Telefonnummer:phone number,Dateien:files,Datei:file,Dokument:document,Dokumente:documents,Währung:currency,Wechselkurs:exchange rate,Euro:EUR,Dollar:USD,Buchungskreis:company code,Buchungskreise:company codes,Liquidität:liquidity,Cashflow:cash flow,Geldfluss:cash flow,Stand:status,gesamte:whole,neuen:new,neuer:new,neue:new,anlegen:create,angelegt:created,prüft:checks,prüfen:check,darf:may,dürfen:may,muss:must,müssen:must,kann:can,können:can,soll:should,liegt:is,liegen:are,steht:is,haben:have,hat:has,wurden:were,werden:are,wird:is,alle:all,jede:each,jeder:each,jedes:each,Deutschland:Germany,Österreich:Austria,Schweiz:Switzerland,Frankreich:France,Spanien:Spain,Italien:Italy,Indien:India,Großbritannien:the United Kingdom,Vereinigten:United,Staaten:States,Niederlande:the Netherlands,Mexiko:Mexico,Brasilien:Brazil,Australien:Australia').split(',').forEach(x => { const [a, b] = x.split(':'); const k = low(a); BACK.set('de' + k, b); if (!EN.has(k) && !BACK.has(k)) BACK.set(k, b); });
  L.toEn = w => BACK.get(w) || null;

  const ART = { de: { the: { r: 'der', e: 'die', s: 'das', p: 'die' }, a: { r: 'ein', e: 'eine', s: 'ein', p: '' } }, es: { the: { m: 'el', f: 'la', pm: 'los', pf: 'las' }, a: { m: 'un', f: 'una', pm: 'unos', pf: 'unas' } }, fr: { the: { m: 'le', f: 'la', pm: 'les', pf: 'les' }, a: { m: 'un', f: 'une', pm: 'des', pf: 'des' } }, it: { the: { m: 'il', f: 'la', pm: 'i', pf: 'le' }, a: { m: 'un', f: 'una', pm: 'dei', pf: 'delle' } }, pt: { the: { m: 'o', f: 'a', pm: 'os', pf: 'as' }, a: { m: 'um', f: 'uma', pm: 'uns', pf: 'umas' } } };
  const POSS = { de: { my: 'mein', our: 'unser', your: 'Ihr', his: 'sein', her: 'ihr', their: 'ihr', this: 'dies' }, es: { my: ['mi', 'mi', 'mis'], our: ['nuestro', 'nuestra', 'nuestros'], your: ['su', 'su', 'sus'], his: ['su', 'su', 'sus'], her: ['su', 'su', 'sus'], their: ['su', 'su', 'sus'], this: ['este', 'esta', 'estos'] }, fr: { my: ['mon', 'ma', 'mes'], our: ['notre', 'notre', 'nos'], your: ['votre', 'votre', 'vos'], his: ['son', 'sa', 'ses'], her: ['son', 'sa', 'ses'], their: ['leur', 'leur', 'leurs'], this: ['ce', 'cette', 'ces'] }, it: { my: ['il mio', 'la mia', 'i miei'], our: ['il nostro', 'la nostra', 'i nostri'], your: ['il Suo', 'la Sua', 'i Suoi'], his: ['il suo', 'la sua', 'i suoi'], her: ['il suo', 'la sua', 'i suoi'], their: ['il loro', 'la loro', 'i loro'], this: ['questo', 'questa', 'questi'] }, pt: { my: ['meu', 'minha', 'meus'], our: ['nosso', 'nossa', 'nossos'], your: ['seu', 'sua', 'seus'], his: ['seu', 'sua', 'seus'], her: ['seu', 'sua', 'seus'], their: ['seu', 'sua', 'seus'], this: ['este', 'esta', 'estes'] } };
  // what to do, as in the steps of a notebook ("Load the data and clean it"): the infinitive, in German and Hindi at the end
  const TODO = new Map(`
load|laden|cargar|charger|caricare|carregar|लोड करें
clean|bereinigen|limpiar|nettoyer|pulire|limpar|साफ़ करें
train|trainieren|entrenar|entraîner|addestrare|treinar|प्रशिक्षित करें
register|registrieren|registrar|enregistrer|registrare|registrar|पंजीकृत करें
evaluate|bewerten|evaluar|évaluer|valutare|avaliar|मूल्यांकन करें
create|erstellen|crear|créer|creare|criar|बनाएँ
calculate|berechnen|calcular|calculer|calcolare|calcular|गणना करें
compute|berechnen|calcular|calculer|calcolare|calcular|गणना करें
group|gruppieren|agrupar|regrouper|raggruppare|agrupar|समूहित करें
filter|filtern|filtrar|filtrer|filtrare|filtrar|फ़िल्टर करें
join|verbinden|unir|joindre|unire|unir|जोड़ें
save|speichern|guardar|enregistrer|salvare|salvar|सहेजें
write|schreiben|escribir|écrire|scrivere|escrever|लिखें
read|lesen|leer|lire|leggere|ler|पढ़ें
compare|vergleichen|comparar|comparer|confrontare|comparar|तुलना करें
find|finden|encontrar|trouver|trovare|encontrar|खोजें
explore|untersuchen|explorar|explorer|esplorare|explorar|जाँच करें
predict|vorhersagen|predecir|prédire|prevedere|prever|अनुमान लगाएँ
prepare|vorbereiten|preparar|préparer|preparare|preparar|तैयार करें
run|ausführen|ejecutar|exécuter|eseguire|executar|चलाएँ
display|anzeigen|mostrar|afficher|mostrare|exibir|दिखाएँ
show|zeigen|mostrar|afficher|mostrare|mostrar|दिखाएँ
deploy|bereitstellen|desplegar|déployer|distribuire|implantar|डिप्लॉय करें
explain|erklären|explicar|expliquer|spiegare|explicar|समझाएँ
describe|beschreiben|describir|décrire|descrivere|descrever|वर्णन करें
use|verwenden|usar|utiliser|usare|usar|उपयोग करें
add|hinzufügen|añadir|ajouter|aggiungere|adicionar|जोड़ें
remove|entfernen|eliminar|supprimer|rimuovere|remover|हटाएँ
import|importieren|importar|importer|importare|importar|इम्पोर्ट करें
export|exportieren|exportar|exporter|esportare|exportar|एक्सपोर्ट करें
define|definieren|definir|définir|definire|definir|परिभाषित करें
set|festlegen|establecer|définir|impostare|definir|सेट करें
select|auswählen|seleccionar|sélectionner|selezionare|selecionar|चुनें
choose|auswählen|elegir|choisir|scegliere|escolher|चुनें
sort|sortieren|ordenar|trier|ordinare|ordenar|क्रमबद्ध करें
count|zählen|contar|compter|contare|contar|गिनें
plot|darstellen|representar|tracer|rappresentare|representar|प्लॉट करें
visualize|visualisieren|visualizar|visualiser|visualizzare|visualizar|विज़ुअलाइज़ करें
analyze|analysieren|analizar|analyser|analizzare|analisar|विश्लेषण करें
build|erstellen|construir|construire|costruire|construir|बनाएँ
start|starten|iniciar|démarrer|avviare|iniciar|शुरू करें
stop|stoppen|detener|arrêter|arrestare|parar|रोकें
test|testen|probar|tester|testare|testar|परीक्षण करें
check|prüfen|comprobar|vérifier|controllare|verificar|जाँचें
change|ändern|cambiar|modifier|modificare|alterar|बदलें
update|aktualisieren|actualizar|mettre à jour|aggiornare|atualizar|अपडेट करें
delete|löschen|eliminar|supprimer|eliminare|excluir|हटाएँ
open|öffnen|abrir|ouvrir|aprire|abrir|खोलें
close|schließen|cerrar|fermer|chiudere|fechar|बंद करें
convert|umwandeln|convertir|convertir|convertire|converter|बदलें
combine|kombinieren|combinar|combiner|combinare|combinar|मिलाएँ
summarize|zusammenfassen|resumir|résumer|riassumere|resumir|सारांश बनाएँ
aggregate|aggregieren|agregar|agréger|aggregare|agregar|एकत्र करें
draw|zeichnen|dibujar|dessiner|disegnare|desenhar|बनाएँ
print|ausgeben|imprimir|afficher|stampare|imprimir|प्रिंट करें
send|senden|enviar|envoyer|inviare|enviar|भेजें
answer|beantworten|responder|répondre à|rispondere a|responder|उत्तर दें
ask|fragen|preguntar|demander|chiedere|perguntar|पूछें
install|installieren|instalar|installer|installare|instalar|इंस्टॉल करें
review|überprüfen|revisar|revoir|rivedere|revisar|समीक्षा करें
monitor|überwachen|supervisar|surveiller|monitorare|monitorar|निगरानी करें
split|aufteilen|dividir|diviser|dividere|dividir|विभाजित करें
fill|füllen|rellenar|remplir|riempire|preencher|भरें
replace|ersetzen|reemplazar|remplacer|sostituire|substituir|बदलें
publish|veröffentlichen|publicar|publier|pubblicare|publicar|प्रकाशित करें`.trim().split('\n').map(l => { const p = l.split('|'); return [p[0], p]; }));
  // these are nouns as well: they are only read as a verb before an article, a pronoun or a number
  const BOTH = /^(?:test|plot|count|group|filter|join|set|sort|start|stop|change|update|check|display|show|use|run|review|answer|clean|open|close|save|build|split|fill|monitor|export|import|select|train|load|read|write|send|find|explore|add|ask)$/; const DET = /^(?:the|a|an|all|each|every|this|these|my|our|your|it|them|one|two|three|only|both|some|new|missing|empty|\d.*)$/i;
  const isTodo = (w, next) => TODO.has(low(w)) && (!BOTH.test(low(w)) || !!next && DET.test(next));
  // German endings by case: the, ein (also mein, kein) and the strong ones of dies-, jed- and of adjectives without an article
  const DE = { the: { nom: { r: 'der', e: 'die', s: 'das', p: 'die' }, acc: { r: 'den', e: 'die', s: 'das', p: 'die' }, dat: { r: 'dem', e: 'der', s: 'dem', p: 'den' } }, ein: { nom: { r: '', e: 'e', s: '', p: 'e' }, acc: { r: 'en', e: 'e', s: '', p: 'e' }, dat: { r: 'em', e: 'er', s: 'em', p: 'en' } }, dies: { nom: { r: 'er', e: 'e', s: 'es', p: 'e' }, acc: { r: 'en', e: 'e', s: 'es', p: 'e' }, dat: { r: 'em', e: 'er', s: 'em', p: 'en' } }, weak: { nom: { r: 'e', e: 'e', s: 'e', p: 'en' }, acc: { r: 'en', e: 'e', s: 'e', p: 'en' }, dat: { r: 'en', e: 'en', s: 'en', p: 'en' } }, mix: { nom: { r: 'er', e: 'e', s: 'es', p: 'en' }, acc: { r: 'en', e: 'e', s: 'es', p: 'en' }, dat: { r: 'en', e: 'en', s: 'en', p: 'en' } } };
  const CASE = { with: 'dat', from: 'dat', of: 'dat', by: 'dat', after: 'dat', since: 'dat', at: 'dat', to: 'dat', in: 'dat', on: 'dat', before: 'dat', between: 'dat', for: 'acc', without: 'acc', until: 'acc', about: 'acc', as: 'nom', that: 'nom', which: 'nom', if: 'nom', when: 'nom', where: 'nom', because: 'nom', but: 'nom' };
  const EVERY = { de: 'jed', es: 'cada', fr: 'chaque', it: 'ogni', pt: 'cada', hi: 'हर' }; const ALL = { es: ['todos los', 'todas las'], fr: ['tous les', 'toutes les'], it: ['tutti i', 'tutte le'], pt: ['todos os', 'todas as'] };
  // forms of need, want, like, love, have by person: I | we | he, she, it | they
  const PV = { de: { need: 'brauche|brauchen|braucht|brauchen', want: 'möchte|möchten|möchte|möchten', like: 'mag|mögen|mag|mögen', love: 'liebe|lieben|liebt|lieben', have: 'habe|haben|hat|haben' }, es: { need: 'necesito|necesitamos|necesita|necesitan', want: 'quiero|queremos|quiere|quieren', like: 'me gusta|nos gusta|le gusta|les gusta', love: 'me encanta|nos encanta|le encanta|les encanta', have: 'tengo|tenemos|tiene|tienen' }, fr: { need: 'ai besoin de|avons besoin de|a besoin de|ont besoin de|avez besoin de', want: 'veux|voulons|veut|veulent|voulez', like: 'aime|aimons|aime|aiment|aimez', love: 'adore|adorons|adore|adorent|adorez', have: 'ai|avons|a|ont|avez' }, it: { need: 'ho bisogno di|abbiamo bisogno di|ha bisogno di|hanno bisogno di', want: 'voglio|vogliamo|vuole|vogliono', like: 'mi piace|ci piace|gli piace|a loro piace', love: 'adoro|adoriamo|adora|adorano', have: 'ho|abbiamo|ha|hanno' }, pt: { need: 'preciso de|precisamos de|precisa de|precisam de', want: 'quero|queremos|quer|querem', like: 'gosto de|gostamos de|gosta de|gostam de', love: 'adoro|adoramos|adora|adoram', have: 'tenho|temos|tem|têm' } };
  const PART = /^(?:saved|stored|loaded|created|calculated|trained|grouped|shown|used|added|removed|sorted|filtered|registered|deployed|cleaned|written)$/i;
  // can, must and should: the verb behind them stays an infinitive, in German at the end of the part of the sentence
  const MODAL = { de: { can: 'kann|können|kann|können', must: 'muss|müssen|muss|müssen', should: 'sollte|sollten|sollte|sollten' }, es: { can: 'puedo|podemos|puede|pueden', must: 'debo|debemos|debe|deben', should: 'debería|deberíamos|debería|deberían' }, fr: { can: 'peux|pouvons|peut|peuvent|pouvez', must: 'dois|devons|doit|doivent|devez', should: 'devrais|devrions|devrait|devraient|devriez' }, it: { can: 'posso|possiamo|può|possono', must: 'devo|dobbiamo|deve|devono', should: 'dovrei|dovremmo|dovrebbe|dovrebbero' }, pt: { can: 'posso|podemos|pode|podem', must: 'devo|devemos|deve|devem', should: 'deveria|deveríamos|deveria|deveriam' } };
  // "we load": the verb for we, made from the infinitive
  const NOUS = { prédire: 'prédisons', construire: 'construisons', écrire: 'écrivons', lire: 'lisons', décrire: 'décrivons', joindre: 'joignons', ouvrir: 'ouvrons', revoir: 'revoyons', 'répondre à': 'répondons à', 'mettre à jour': 'mettons à jour' };
  const SEP = /^(vorher|vor|hinzu|aus|an(?!alys)|dar|bereit|fest|um|zusammen|auf)(.+)$/;
  const weDo = (V, to) => to === 'es' || to === 'pt' ? V.replace(/([aei])r$/, '$1mos') : to === 'it' ? V.replace(/^(.*?)(?:are|ere|ire)(?= |$)/, (m, a) => a + (/[cg]$/.test(a) && /are$/.test(m) ? 'h' : '') + 'iamo').replace(/iiamo/, 'iamo') : to === 'fr' ? NOUS[V] || V.replace(/ger$/, 'geons').replace(/cer$/, 'çons').replace(/er$/, 'ons').replace(/ir$/, 'issons') : V;
  // "sends", "imports": the verb for he, she and it, made from the infinitive
  const third = (V, to) => to === 'es' || to === 'pt' ? (to === 'es' && V === 'enviar' ? 'envía' : V.replace(/ar$/, 'a').replace(/[ei]r$/, 'e')) : to === 'it' ? V.replace(/^(.*?)(are|ere|ire)(?= |$)/, (m, a, e) => a + (e === 'are' ? 'a' : 'e')) : to === 'fr' ? V.replace(/^(\S*?)er(?= |$)/, '$1e').replace(/oye$/, 'oie').replace(/^(\S*)ir$/, '$1it').replace(/^(\S*?)re(?= |$)/, '$1').replace(/^mett /, 'met ') : V.replace(/(e?)n$/, (m, e) => e ? '' : '').replace(/([dt])$/, '$1e') + 't';
  // two nouns in a row: "invoice number" → "Rechnungsnummer", "número de factura"
  const glue = w => /^Verkäufe$/.test(w) ? 'Verkaufs' : /(?:ung|tion|heit|keit|tät|schaft|ing)$/.test(w) ? w + 's' : /e$/.test(w) ? w + 'n' : /(?:ant|ent|ist)$/.test(w) && !/ment$/.test(w) ? w + 'en' : w;
  const DROP = { es: /^(?:yo|nosotros|él|ella|ellos|usted)$/, it: /^(?:io|noi|lui|lei|loro)$/i, pt: /^(?:eu|nós)$/ };
  const HP = { my: 'मेरा', our: 'हमारा', your: 'आपका', his: 'उसका', her: 'उसका', their: 'उनका', this: 'यह' };
  const look = (w, kinds) => { const l = low(w); let e = EN.get(l); let pl = false; if (!e || (kinds && !e.some(d => kinds.includes(d.k)))) { const s = l.replace(/ies$/, 'y'), t = l.replace(/es$/, ''), u = l.replace(/s$/, ''); const e2 = [s, u, t].filter(x => x !== l).map(x => EN.get(x)).find(x => x && x.some(d => d.k === 'n')); if (e2) { e = e2; pl = true; } } if (!e) return null; const d = (kinds && e.find(x => kinds.includes(x.k))) || e[0]; return { d, pl: pl && d.k === 'n' }; };
  // English → other language, word groups with article, adjectives and noun first
  const HF = /(?:तालिका|बिक्री|बेकरी|क्वेरी|पंक्ति|संख्या|रिपोर्ट|राशि|कंपनी|गुणवत्ता|सेवा|डिलीवरी|कीमत|लागत|टीम|बैठक|फ़ाइल|सूची|श्रेणी|तारीख|अवधि|मुद्रा|समीक्षा|जानकारी|पाइपलाइन|स्क्रिप्ट|लाइब्रेरी|यात्रा|दूरी|भावना|सटीकता|पहुँच|खोज|तुलना|मदद|परियोजना|प्रणाली|योजना|समस्या|त्रुटि|नोटबुक|सेल|आवश्यकता|सहायता|तिमाही)$/; const PO = { in: 'में', on: 'पर', at: 'पर', from: 'से', with: 'के साथ', without: 'के बिना', for: 'के लिए', after: 'के बाद', before: 'से पहले', since: 'से', until: 'तक', about: 'के बारे में', between: 'के बीच', to: 'को', as: 'के रूप में', than: 'से' };
  const NV = { गणना: 'की', तुलना: 'की', समीक्षा: 'की', निगरानी: 'की', उपयोग: 'का', अनुमान: 'का', विश्लेषण: 'का', मूल्यांकन: 'का', वर्णन: 'का', परीक्षण: 'का', सारांश: 'का' }; const withV = (o, v) => { const n = NV[v.split(' ')[0]]; return o && n ? `${obl(o)} ${n} ${v}` : [o, v].filter(Boolean).join(' '); }; const obl = t => t.replace(/^यह(?= )/, 'इस').replace(/^ये(?= )/, 'इन').split(' ').map(w => /ा$/.test(w) && !HF.test(w) && !/^(?:डेटा|का|था|किया|सभा)$/.test(w) ? w.replace(/या$/, 'ए').replace(/ा$/, 'े') : w).join(' '); const TOWHO = { हम: 'हमें', मैं: 'मुझे', आप: 'आपको', वे: 'उन्हें', वह: 'उसे', यह: 'इसे' };
  const manyHi = t => HF.test(t) ? t.replace(/ी$/, 'ियाँ').replace(/ा$/, 'ाएँ').replace(/([क-हज़ड़फ़])$/, '$1ें') : t.replace(/ा$/, 'े');
  const hindi = text => String(text).replace(/^(we|I|you)( .*?)\s+and\s+([a-z]+)(?=\s)/i, (m, w, a, v) => TODO.has(low(v)) ? `${w}${a} \ue0f0 ${w} ${v}` : m).replace(/ and ([a-z]+s)(?= (?:the|a|an|all|each|every|its|their)\b)/ig, (m, v) => { const l = low(v); return look(l, ['v']) && look(l, ['v']).d.k === 'v' || TODO.has(l.replace(/ies$/, 'y').replace(/s$/, '')) ? ` \ue0f0 ${v}` : m; }).split(/([.!?;:,]+(?:\s+|$)|\s+(?:but|because|\ue0f0(?: we| I| you)?)\s+)/i).map((p, n) => { if (n % 2) return /but/i.test(p) ? ' लेकिन ' : /because/i.test(p) ? ' क्योंकि ' : /\ue0f0/.test(p) ? ' और ' : p; if (!/\p{L}/u.test(p)) return p;
    const tk = p.match(/[\p{L}\p{M}'’]+(?:-[\p{L}]+)*|\d[\d.,:]*\d|\d|[^\s\p{L}\d]/gu) || []; const NP = i => { let k = i; const l = low(tk[k] || ''); const det = /^(?:the|a|an|my|our|your|his|her|their|this|these|each|every|all)$/.test(l) ? l : ''; if (det) k++; const a = []; while (tk[k] && look(tk[k], ['a']) && look(tk[k], ['a']).d.k === 'a' && tk[k + 1]) a.push(look(tk[k++], ['a']).d.f[6]); const two = tk[k + 1] && look(`${tk[k]} ${tk[k + 1]}`, ['n']); const x = two && two.d.k === 'n' ? two : tk[k] ? look(tk[k], ['n']) : null; if (!x || x.d.k !== 'n') { if ((det || a.length) && tk[k] && !look(tk[k])) return { t: [/^(?:each|every)$/.test(det) ? 'हर' : det === 'all' ? 'सभी' : HP[det] || (/^an?$/.test(det) ? 'एक' : ''), ...a, tk[k]].filter(Boolean).join(' '), i: k + 1 }; return null; } const own = HP[det]; const noun = x.pl ? manyHi(x.d.f[6]) : x.d.f[6]; const f = HF.test(x.d.f[6]); return { t: [/^(?:each|every)$/.test(det) ? 'हर' : det === 'all' ? 'सभी' : det === 'these' ? 'ये' : own ? (f ? own.replace(/ा$/, 'ी') : own) : /^an?$/.test(det) ? 'एक' : '', ...a, noun].filter(Boolean).join(' '), i: k + (x === two ? 2 : 1), f, pl: x.pl }; };
    const subj = []; const mid = []; const obj = []; let verb = ''; let now = subj; let i = 0; let f = false; let plS = false; const tail = [];
    while (i < tk.length) { const l = low(tk[i]); const pp = l === 'by' || l === 'per' || PO[l]; if (pp && !(l === 'to' && TODO.has(low(tk[i + 1] || '')))) { const L = []; let k = i + 1; let q = NP(k); while (q) { L.push(q.t); k = q.i; if (/^(?:and|or)$/i.test(tk[k] || '') && NP(k + 1)) { L.push(low(tk[k]) === 'or' ? 'या' : 'और'); q = NP(k + 1); } else if (low(tk[k] || '') === 'of' && NP(k + 1)) { const o = NP(k + 1); L.splice(0, L.length, `${o.t} ${q.f ? 'की' : 'के'} ${L.join(' ')}`); k = o.i; q = null; } else q = null; } if (!L.length && tk[k]) { const d = look(tk[k]); L.push(d ? d.d.f[6] : tk[k]); k++; } const t = obl(L.join(' ')); (verb && now !== subj && !obj.length ? mid : now === subj && !verb && subj.length ? subj : mid).push(l === 'per' ? `प्रति ${t}` : `${t} ${l === 'by' ? (/^(?:the|a|an|our|your|my)$/i.test(tk[i + 1] || '') ? 'द्वारा' : 'के अनुसार') : PO[l]}`); i = k; continue; }
      if (l === 'to' && TODO.has(low(tk[i + 1] || ''))) { const V = TODO.get(low(tk[i + 1]))[6]; const r = hindi(tk.slice(i + 2).join(' ')); tail.push(`${withV(r, V.replace(/(?:ें|एँ)$/, 'ने'))} के लिए`.trim()); break; }
      if (/^(?:can|must|should)$/.test(l) && TODO.has(low(tk[i + 1] || '')) && !verb) { const V = TODO.get(low(tk[i + 1]))[6]; verb = l === 'can' ? V.replace(/(?:ें|एँ)$/, '') + ' सकते हैं' : V.replace(/(?:ें|एँ)$/, 'ना') + (l === 'must' ? ' होगा' : ' चाहिए'); if (l !== 'can' && subj.length) subj[subj.length - 1] = TOWHO[subj[subj.length - 1]] || subj[subj.length - 1] + ' को'; now = obj; i += 2; continue; }
      if (l === 'of') { const L = []; let k = i + 1; let q = NP(k); while (q) { L.push(q.t); k = q.i; if (/^(?:and|or)$/i.test(tk[k] || '') && NP(k + 1)) { L.push('और'); q = NP(k + 1); } else q = null; } if (!L.length && tk[k]) { const d = look(tk[k]); L.push(d ? d.d.f[6] : tk[k]); k++; while (/^and$/i.test(tk[k] || '') && tk[k + 1] && look(tk[k + 1])) { L.push('और', look(tk[k + 1]).d.f[6]); k += 2; } } const last = now.pop() || ''; now.push(`${L.join(' ')} ${HF.test(last.replace(/ियाँ$/, 'ी').replace(/ाएँ$/, 'ा')) ? 'की' : /े$/.test(last) ? 'के' : 'का'} ${last}`.trim()); i = k; continue; }
      if (/^(?:is|are|was|were)$/.test(l)) { verb = { is: 'है', are: 'हैं', was: 'था', were: 'थे' }[l]; now = obj; i++; continue; }
      if ((subj.length || n > 1 && !i) && (TODO.has(l) || /s$/.test(l) && TODO.has(l.replace(/ies$/, 'y').replace(/s$/, '')) && !look(l, ['v', 'n', 'a'])) && !verb) { if (!TODO.has(l)) { verb = TODO.get(l.replace(/ies$/, 'y').replace(/s$/, ''))[6].replace(/(?:ें|एँ)$/, f ? 'ती है' : 'ता है'); now = obj; i++; continue; } verb = TODO.get(l)[6].replace(/(?:ें|एँ)$/, 'ते हैं'); now = obj; i++; continue; }
      const v = look(tk[i], ['v']); if (v && v.d.k === 'v' && !verb && (subj.length || n > 1 && !i)) { verb = v.d.f[6]; if (verb === 'चाहिए' && subj.length) subj[subj.length - 1] = TOWHO[subj[subj.length - 1]] || subj[subj.length - 1] + ' को'; if (f) verb = verb.replace(/ता है$/, 'ती है'); if (plS) verb = verb.replace(/ता है$/, 'ते हैं'); now = obj; i++; continue; }
      const q = NP(i); if (q) { if (now === subj && !subj.length) { f = q.f; plS = q.pl; } now.push(q.t); i = q.i; continue; }
      const d = look(tk[i]); now.push(d ? d.d.f[6] : tk[i]); i++; }
    const has = /^में शामिल/.test(verb); const S = has ? obl(subj.join(' ')) + ' में' : subj.join(' '); return [S, ...tail, ...mid, withV(obj.join(' '), has ? verb.slice(4) : verb)].filter(Boolean).join(' '); }).join('').replace(/\s+([,.;:!?%)])/g, '$1').replace(/([(])\s+/g, '$1').replace(/\.(\s|$)/g, '।$1');
  const fromEn = (text, to) => cap(todo(text, to) || (to === 'hi' ? hindi(text) : walk(text, to))); const walk = (text, to, cs = 'nom') => { const j = LN.indexOf(to); const T = String(text).match(/[\p{L}\p{M}'’]+(?:-[\p{L}]+)*|\d[\d.,:]*\d|\d|\s+|[^\s\p{L}\d]/gu) || []; const tk = T.filter(x => !/^\s+$/.test(x)); const out = []; let i = 0; let who = 2; let we = false; const isW = x => x && /[\p{L}]/u.test(x);
    while (i < tk.length) { const w = tk[i], l = low(w); if (/^[.!?;:]$/.test(w)) { cs = 'nom'; we = false; } if (l === 'we') we = true; const end = z => { while (z < tk.length && !/^[.,;:!?)]$/.test(tk[z]) && !(low(tk[z]) === 'and' && (isTodo(tk[z + 1] || '', tk[z + 2]) || we && TODO.has(low(tk[z + 1] || '')) && !BOTH.test(low(tk[z + 1] || '')))) && !(low(tk[z]) === 'to' && TODO.has(low(tk[z + 1] || '')))) z++; return z; };
      if (to === 'de' && /^(?:is|are|was|were)$/.test(l) && PART.test(tk[i + 1] || '') && !/^(?:[.,;:!?)]|and)?$/.test(tk[i + 2] || '')) { const z = end(i + 2); out.push({ is: 'wird', are: 'werden', was: 'wurde', were: 'wurden' }[l], walk(tk.slice(i + 2, z).join(' '), to), form(look(tk[i + 1], ['a']).d, j).s); i = z; continue; }
      if (MODAL[to] && MODAL[to][l] && TODO.has(low(tk[i + 1] || ''))) { if (DROP[to] && out.length && DROP[to].test(out[out.length - 1])) out.pop(); const V = TODO.get(low(tk[i + 1]))[j]; const m = MODAL[to][l].split('|')[who] || MODAL[to][l].split('|')[2]; if (to !== 'de') { out.push(m, V); cs = 'acc'; i += 2; continue; } const z = end(i + 2); out.push(m, walk(tk.slice(i + 2, z).join(' '), to, 'acc'), V); i = z; continue; }
      if ((low(tk[i - 1] || '') === 'we' || we && low(tk[i - 1] || '') === 'and' && isTodo(l, tk[i + 1])) && TODO.has(l) && to !== 'hi') { const V = TODO.get(l)[j]; if (to !== 'de') { if (DROP[to] && out.length && DROP[to].test(out[out.length - 1])) out.pop(); out.push(weDo(V, to)); cs = 'acc'; i++; continue; } const m = SEP.exec(V); const z = end(i + 1); out.push(m ? m[2] : V, walk(tk.slice(i + 1, z).join(' '), to, 'acc'), m ? m[1] : ''); i = z; continue; }
      if (l === 'to' && tk[i + 1] && TODO.has(low(tk[i + 1])) && to !== 'hi') { const V = TODO.get(low(tk[i + 1]))[j]; if (to !== 'de') { out.push({ es: 'para', fr: 'pour', it: 'per', pt: 'para' }[to], V); i += 2; continue; } const z = end(i + 2); const m = SEP.exec(V); if (out.length) out.push(','); out.push('um', walk(tk.slice(i + 2, z).join(' '), to, 'acc'), m ? `${m[1]}zu${m[2]}` : `zu ${V}`); i = z; continue; } if (/^(?:i|we|they|you|he|she|it)$/.test(l)) who = { i: 0, we: 1, you: to === 'de' ? 1 : to === 'fr' ? 4 : 2, they: 3 }[l] ?? 2; const pv = PV[to] && PV[to][l.replace(/^has$/, 'have').replace(/^(need|want|like|love)s$/, '$1')]; if (pv && !(i && /^(?:to|not|will|would|can)$/i.test(tk[i - 1]) && l !== 'have') && !/^(?:to|been)$/i.test(tk[i + 1] || '')) { if (DROP[to] && out.length && DROP[to].test(out[out.length - 1])) out.pop(); else if (/^(?:es)$/.test(to) && /^(?:like|love)/.test(l) && out.length) out[out.length - 1] = ('a ' + out[out.length - 1]).replace(/^a el /, 'al '); else if (to === 'it' && /^like/.test(l) && out.length) out[out.length - 1] = 'a ' + out[out.length - 1].replace(/^il /, 'il '); out.push(pv.split('|')[who]); cs = 'acc'; i++; continue; } if (!isW(w)) { out.push(w); i++; continue; }
      const vs = /s$/.test(l) && i && !EN.get(l + ' ' + low(tk[i + 1] || '')) && DET.test(tk[i + 1] || '') && !/^(?:the|an?|my|our|your|his|her|their|this|these|all|each|every|of|for|in|with|by)$/i.test(tk[i - 1]) && (EN.get(l) || []).find(d => d.k === 'v'); if (vs) { if (DROP[to] && out.length && /^(?:it|he|she)$/i.test(tk[i - 1]) && to !== 'pt') out.pop(); out.push(form(vs, j).s); cs = /^(?:is|has|was)$/.test(l) && l !== 'has' ? 'nom' : 'acc'; i++; continue; }
      const two = tk[i + 1] && EN.get(l + ' ' + low(tk[i + 1])); if (two) { out.push(form(two[0], j).s); i += 2; continue; }
      const det = /^(?:the|a|an|my|our|your|his|her|their|this|these|each|every|all)$/.test(l) ? l : ''; let k = det ? i + 1 : i; const adj = []; const adv = []; while (k < tk.length && isW(tk[k])) { const x = look(tk[k], ['a']); if (/^(?:very|too|more)$/i.test(tk[k]) && look(tk[k + 1] || '', ['a']) && look(tk[k + 1], ['a']).d.k === 'a') { adv.push(form(look(tk[k]).d, j).s); k++; continue; } if (x && x.d.k === 'a' && isW(tk[k + 1])) { adj.push(form(x.d, j)); k++; } else break; }
      const n2 = tk[k] && tk[k + 1] && isW(tk[k + 1]) ? look(`${tk[k]} ${tk[k + 1]}`, ['n']) : null; const n = n2 && n2.d.k === 'n' ? n2 : tk[k] && isW(tk[k]) ? look(tk[k], ['n']) : null; if (n && n === n2) k++; let nn = n && n.d.k === 'n' ? n : null;
      if (nn && (det || adj.length || nn)) { const f = form(nn.d, j); if (to === 'hi') { out.push([/^(?:each|every)$/.test(det) ? EVERY.hi : det === 'all' ? 'सभी' : det && HP[det] ? HP[det] : det === 'a' || det === 'an' ? 'एक' : '', ...adv, ...adj.map(a => a.s), nn.d.f[6]].filter(Boolean).join(' ')); i = k + 1; continue; } if (f.g === 'x') { out.push(f.s); i = k + 1; continue; } const f2 = n !== n2 && tk[k + 1] && isW(tk[k + 1]) && !EN.has(low(`${tk[k]} ${tk[k + 1]}`)) ? look(tk[k + 1], ['n']) : null; const comp = f2 && f2.d.k === 'n' && !TODO.has(low(tk[k + 1])) && !(look(tk[k + 1], ['v']) || { d: {} }).d.k.startsWith('v') ? form(f2.d, j) : null; const first = f; const f0 = f; if (comp) { Object.assign(f0, { g: comp.g, q: comp.q, s: to === 'de' ? glue(first.s) + low(comp.s) : `${comp.s} ${to === 'it' ? 'di' : 'de'} ${first.s}`, p: to === 'de' ? glue(first.s) + low(comp.p || comp.s) : (comp.g === 'p' ? comp.s : plural[to](comp.s)) + ` ${to === 'it' ? 'di' : 'de'} ${first.s}` }); nn = f2; k++; } const pl = nn.pl || f.g === 'p'; who = pl ? 3 : 2;
        if (to === 'de') { const g = pl ? 'p' : f.g; const noun = (pl ? f.p || f.s : f.s) + (pl && cs === 'dat' && !/[ns]$/.test(f.p || f.s) ? 'n' : ''); const every = /^(?:each|every)$/.test(det); const dies = /^this|^these/.test(det) || every || det === 'all'; const d0 = det === 'the' ? DE.the[cs][g] : /^an?$/.test(det) ? g === 'p' ? '' : 'ein' + DE.ein[cs][g] : dies ? (every ? 'jed' : det === 'all' ? 'all' : 'dies') + DE.dies[cs][g] : det ? POSS.de[det] + DE.ein[cs][g] : ''; const end = (det === 'the' || dies ? DE.weak : det ? DE.mix : DE.dies)[cs][g]; out.push([d0, ...adv, ...adj.map(a => a.s.replace(/^hoch$/, 'hoh').replace(/e$/, '') + end), noun].filter(Boolean).join(' ')); }
        else { const g = f.g === 'p' ? (f.q ? 'f' : 'm') : f.g; const noun = pl ? f.g === 'p' ? f.s : comp ? f.p : plural[to](f.s) : f.s; let d0 = det === 'the' ? ART[to].the[(pl ? 'p' : '') + g] : /^an?$/.test(det) ? ART[to].a[(pl ? 'p' : '') + g] : /^(?:each|every)$/.test(det) ? EVERY[to] : det === 'all' ? ALL[to][g === 'f' ? 1 : 0] : det ? POSS[to][det === 'these' ? 'this' : det][pl ? 2 : g === 'f' ? 1 : 0] : ''; const pre = adj.filter(a => ({ fr: /^(?:bon|mauvais|nouveau|grand|petit|beau|vieux|premier|dernier|prochain)$/, es: /^(?:nuevo|bueno|malo|grande|primero|último|próximo|excelente|hermoso)$/, it: /^(?:nuovo|buono|cattivo|grande|piccolo|bello|primo|ultimo|prossimo|ottimo)$/, pt: /^(?:novo|bom|grande|pequeno|primeiro|último|próximo|ótimo|excelente|bonito)$/ })[to].test(a.s)); const post = adj.filter(a => !pre.includes(a)); const sh = x => to === 'es' && g === 'm' && !pl ? x.replace(/^bueno$/, 'buen').replace(/^malo$/, 'mal').replace(/^primero$/, 'primer').replace(/^grande$/, 'gran') : to === 'es' && !pl ? x.replace(/^grande$/, 'gran') : to === 'it' && g === 'm' && !pl ? x.replace(/^buono$/, 'buon').replace(/^bello$/, 'bel') : x; let s = [...pre.map(a => sh(fem(to, a, g, pl))), noun, ...adv, ...post.map(a => fem(to, a, g, pl))].join(' '); if (/^[aeiouhéèêàâîô]/i.test(s) && ((to === 'fr' && /^l[ea]$/.test(d0)) || (to === 'it' && /^(?:il|la|lo)$/.test(d0)))) { d0 = "l'"; s = d0 + s; d0 = ''; } else if (to === 'fr' && g === 'f' && /^[aeiouhéè]/i.test(s) && /^(?:ma|sa)$/.test(d0)) d0 = d0 === 'ma' ? 'mon' : 'son'; else if (to === 'fr' && d0 === 'ce' && /^[aeiouhéè]/i.test(s)) d0 = 'cet'; out.push([d0, s].filter(Boolean).join(' ')); out.g = g; out.pl = pl; } i = k + 1; continue; }
      if (det && !nn && !/^(?:each|every|all)$/.test(det)) { if (det === 'the' || /^an?$/.test(det)) { const x = tk[i + 1]; out.push(to === 'hi' ? '' : to === 'de' ? (det === 'the' ? 'das' : 'ein') : ART[to][det === 'the' ? 'the' : 'a'].m); if (x) { /* the unknown noun follows as it is */ } } else out.push(to === 'hi' ? HP[det === 'these' ? 'this' : det] : to === 'de' ? POSS.de[det === 'these' ? 'this' : det] + (det === 'this' ? 'es' : '') : POSS[to][det === 'these' ? 'this' : det][0]); i++; continue; }
      const stem = l.replace(/ies$/, 'y').replace(/s$/, ''); if (/s$/.test(l) && TODO.has(stem) && !look(w, ['v', 'o']) && i && DET.test(tk[i + 1] || '')) { out.push(third(TODO.get(stem)[j], to)); cs = 'acc'; i++; continue; } const prev = low(tk[i - 1] || ''); const x = look(w, /^(?:to|will|can|must|please|i|we|you|they|not|don't)$/.test(prev) ? ['v', 'o'] : null); if (x) { const f = form(x.d, j); if (x.d.k === 'v') cs = /^(?:is|are|was|were)$/.test(l) ? 'nom' : 'acc'; else if (CASE[l]) cs = CASE[l]; const nx = low(tk[i + 1] || ''); if (l === 'on' && to === 'de' && /^(?:the|a|an|this|these|each|every|our|your|my)$/.test(nx)) { out.push('auf'); i++; continue; } if (l === 'by' && /^(?:de|it|fr|es|pt)$/.test(to) && nx && isW(nx) && !/^(?:the|a|an|this|our|your|my)$/.test(nx) && look(nx, ['n']) && look(nx, ['n']).d.k === 'n') { out.push({ de: 'nach', it: 'per', fr: 'par', es: 'por', pt: 'por' }[to]); i++; continue; } out.push(x.d.k === 'a' && to !== 'de' && to !== 'hi' && out.g ? fem(to, f, out.g, out.pl) : f.s); } else out.push({ "don't": 'not', "doesn't": 'not', "didn't": 'not', "isn't": 'is not', "wasn't": 'was not', "it's": 'it is', "i'm": 'I am' }[l] ? fromEn({ "don't": 'not', "doesn't": 'not', "didn't": 'not', "isn't": 'is not', "wasn't": 'was not', "it's": 'it is', "i'm": 'I am' }[l], to).toLowerCase() : w); i++; }
    let s = out.filter(Boolean).join(' '); if (to === 'es' || to === 'pt' || to === 'it') s = s.replace(to === 'es' ? /\b(es|son|fue|tiene|funciona|puede) no\b/g : to === 'pt' ? /\b(é|são|foi|tem|funciona|pode) não\b/g : /\b(è|sono|era|ha|funziona|può) non\b/g, (m, v) => `${{ es: 'no', pt: 'não', it: 'non' }[to]} ${v}`); if (to === 'fr') s = s.replace(/\b(est|sont|était|a|fonctionne|peut|montre) ne pas\b/g, "ne $1 pas").replace(/\bne (est|était|a)\b/g, "n'$1").replace(/\b(je) (ai|adore|aime)\b/gi, "j'$2").replace(/\bde (l[ea]s?)\b/g, (m, a) => a === 'le' ? 'du' : a === 'les' ? 'des' : m).replace(/(^|\s)à le(?=\s)/g, '$1au'); if (to === 'es') s = s.replace(/\bes (en|entre|debajo|encima)\b/g, 'está $1').replace(/\bson (en|entre)\b/g, 'están $1').replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al'); if (to === 'pt') s = s.replace(/(^|\s)é (em|entre)\b/g, '$1está $2').replace(/(^|\s)são (em|entre)\b/g, '$1estão $2').replace(/\bde o(s?)\b/g, 'do$1').replace(/\bde a(s?)\b/g, 'da$1').replace(/\bem o(s?)\b/g, 'no$1').replace(/\bem a(s?)\b/g, 'na$1'); if (to === 'de') s = s.replace(/\bkam an ((?:sehr |zu )?[a-zäöüß]+)\b/g, 'kam $1 an').replace(/\bin dem\b/g, 'im').replace(/\bvon dem\b/g, 'vom').replace(/\bzu dem\b/g, 'zum').replace(/\bzu der\b/g, 'zur').replace(/\ban dem\b/g, 'am').replace(/\bbei dem\b/g, 'beim'); if (to === 'it') s = s.replace(/\b(di|in|a|da|su) (il|lo|la|i|gli|le)\b/g, (m, p, a) => ({ di: 'de', in: 'ne', a: 'a', da: 'da', su: 'su' })[p] + ({ il: 'l', lo: 'llo', la: 'lla', i: 'i', gli: 'gli', le: 'lle' })[a]).replace(/\b(di|in|a|da|su) l'/g, (m, p) => `${({ di: 'de', in: 'ne', a: 'a', da: 'da', su: 'su' })[p]}ll'`); if (to === 'fr') s = s.replace(/(^|\s)à les(?=\s)/g, '$1aux').replace(/\bde (?=[aeiouhéèêàâîô])/gi, "d'");
    if (to === 'hi') s = s.replace(/(है|हैं|था|थे)\s+([^,.!?]+)/g, (m, v, r) => `${r.trim()} ${v}`); s = s.replace(/\s+([,.;:!?%)])/g, '$1').replace(/([(])\s+/g, '$1').replace(/\s+'/g, "'").trim(); if (to === 'hi') s = s.replace(/\.(\s|$)/g, '।$1'); walk.g = out.g; walk.pl = out.pl; return s; };
  // "Load the data and clean it." → "Die Daten laden und bereinigen." / "Charger les données et les nettoyer."
  const todo = (text, to) => {
    const j = LN.indexOf(to); const m0 = /^((?:please|then|next|first|now|finally)\b,?\s+)?(.*?)([\s.!:]*)$/is.exec(String(text)); let r = m0[2]; const W0 = r.split(/\s+/); if (!isTodo(W0[0].replace(/[^\w]/g, ''), W0[1]) || W0.length < 2 && !m0[1]) return null; const parts = [];
    const cut = /(,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?|;\s*)([a-z]+)(?=\s+(\S+)|$)/ig; let at = 0; let sep = ''; let m; while ((m = cut.exec(r))) { if (!isTodo(m[2], m[3])) continue; parts.push([sep, r.slice(at, m.index)]); sep = m[1]; at = m.index + m[1].length; } parts.push([sep, r.slice(at)]);
    const res = parts.map(([p, t], n) => {
      const [, v, o] = /^(\S+)\s*([\s\S]*)$/.exec(t); const V = TODO.get(low(v))[j]; const it = /^(?:it|them)\b\s*/i.exec(o); const rest = it ? o.slice(it[0].length) : o; const G = `${walk.pl || /^them/i.test(o) ? 'p' : ''}${walk.g === 'f' ? 'f' : 'm'}`; const x = rest ? (to === 'hi' ? hindi(rest) : walk(rest, to, 'acc')) : ''; let one;
      if (to === 'hi') one = [it && !n ? 'इसे' : '', withV(x, V)]; else if (to === 'de') one = [it && !n ? 'es' : '', x, V]; else if (!it) one = [V, x]; else if (to === 'fr') one = [/^[aeiouhéè]/.test(V) && !/^p/.test(G) ? `l'${V}` : `${/^p/.test(G) ? 'les' : G === 'f' ? 'la' : 'le'} ${V}`, x]; else if (to === 'pt') one = [V.replace(/ar$/, 'á').replace(/er$/, 'ê').replace(/ir$/, 'i') + '-' + ({ m: 'lo', f: 'la', pm: 'los', pf: 'las' })[G], x]; else one = [(to === 'it' ? V.replace(/e$/, '') : V) + (to === 'it' ? { m: 'lo', f: 'la', pm: 'li', pf: 'le' } : { m: 'lo', f: 'la', pm: 'los', pf: 'las' })[G], x];
      const s1 = p ? /and|;/i.test(p) || n === parts.length - 1 ? ` ${{ de: 'und', es: 'y', fr: 'et', it: 'e', pt: 'e', hi: 'और' }[to]} ` : ', ' : ''; return s1 + one.filter(Boolean).join(' ');
    }).join('');
    const lead = m0[1] ? { please: ['Bitte', 'Por favor,', "S'il vous plaît,", 'Per favore,', 'Por favor,', 'कृपया'], then: ['Dann', 'Luego', 'Ensuite,', 'Poi', 'Depois,', 'फिर'], next: ['Danach', 'A continuación,', 'Ensuite,', 'Successivamente,', 'Em seguida,', 'इसके बाद'], first: ['Zuerst', 'Primero,', "D'abord,", 'Prima,', 'Primeiro,', 'पहले'], now: ['Jetzt', 'Ahora,', 'Maintenant,', 'Ora', 'Agora,', 'अब'], finally: ['Zum Schluss', 'Por último,', 'Enfin,', 'Infine,', 'Por fim,', 'अंत में'] }[low(m0[1]).replace(/[^a-z]/g, '')][j - 1] + ' ' : ''; const end = m0[3].trim(); return lead + res + (to === 'hi' && end === '.' ? '।' : end);
  };
  // other language → English, word by word; adjectives behind the noun move in front of it
  // turns of phrase that go wrong word by word
  const PHRASE = { de: [[/\brechne\s+(.+?)\s+in\s+([\p{L}]+)\s+um\b/giu, 'convert $1 to $2'], [/\bwandle\s+(.+?)\s+in\s+([\p{L}]+)\s+um\b/giu, 'convert $1 to $2'], [/\bwie hoch (ist|sind|war|waren)\b/gi, (m, v) => `what ${{ ist: 'is', sind: 'are', war: 'was', waren: 'were' }[v.toLowerCase()]}`], [/\bwie viele\b/gi, 'how many'], [/\bwie viel(?:e[ns]?)?\b/gi, 'how much'], [/\b(?:gibt es|haben wir)\b/gi, 'are there'], [/\bwas (?:steht|sagt)\s+(?:in\s+)?/gi, 'what is in '], [/\b(?:liegen|sind)\s+(?:höher als|größer als|mehr als|über)(?!\p{L})/giu, 'are above'], [/\b(?:liegen|sind)\s+(?:kleiner als|niedriger als|weniger als|unter)(?!\p{L})/giu, 'are below'], [/\bpro\b/gi, 'per'], [/\bwelche[rsnm]?\b/gi, 'which'], [/\bwer\b/gi, 'who'], [/\bim (Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?!\p{L})/giu, (m, n) => `in ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'].indexOf(n.toLowerCase())]}`], [/\bE-Mail(?:-Adresse)?\b/gi, 'email']] };
  const toEnglish = (text0, from) => { const text = (PHRASE[from] || []).reduce((t, [r, x]) => t.replace(r, (...a) => (typeof x === 'string' ? x.replace(/\$(\d)/g, (m, n) => a[n]) : x(...a)).replace(/\p{L}+/gu, w => w + '\u034f')), String(text0)); const T = String(text).match(/[\p{L}\p{M}'’]+(?:-[\p{L}]+)*|\d[\d.,:]*\d|\d|[^\s\p{L}\d]/gu) || []; const A = { der: 'the', die: 'the', das: 'the', dem: 'the', den: 'the', des: 'of the', ein: 'a', eine: 'a', einen: 'a', einem: 'a', einer: 'a', el: 'the', la: 'the', los: 'the', las: 'the', un: 'a', una: 'a', le: 'the', les: 'the', une: 'a', des: 'some', du: 'of the', del: 'of the', al: 'to the', au: 'to the', il: 'the', lo: 'the', gli: 'the', i: 'the', o: 'the', a: 'the', os: 'the', as: 'the', um: 'a', uma: 'a', im: 'in the', am: 'on', zum: 'to the', zur: 'to the', do: 'of the', da: 'of the', mein: 'my', meine: 'my', unser: 'our', unsere: 'our', mi: 'my', mis: 'my', su: 'your', mon: 'my', ma: 'my', mes: 'my', notre: 'our', nos: 'our', votre: 'your', wurde: 'was', bin: 'am', suis: 'am', soy: 'am', estoy: 'am', está: 'is', están: 'are', estaba: 'was', bei: 'at', um: 'by', auf: 'on', wieder: 'again', se: '', ne: '', pas: 'not', nous: 'we', y: 'and' };
    const W = T.map(w => { if (!/\p{L}/u.test(w)) return { t: w }; const l = low(w).replace(/^(?:l|d|j|n|qu|s)['’]/, ''); const b = BACK.get(from + l); if (A[l] !== undefined && !(b && b.length > 3)) return { t: A[l], k: 'o' }; const e = b || BACK.get(l); if (!e) return { t: w }; const d = (EN.get(low(e)) || [{}])[0]; const f = d.k === 'n' && ['de'].includes(from) && form(d, 1).p && low(form(d, 1).p) === l && low(form(d, 1).s) !== l; const pl = f || (plural[from] && d.k === 'n' && l !== low(form(d, LN.indexOf(from)).s) && /s$|i$|e$/.test(l)); return { t: pl ? (/y$/.test(e) ? e.slice(0, -1) + 'ies' : e + 's') : e, k: d.k }; });
    if (from !== 'de') for (let i = 0; i < W.length - 1; i++) if (W[i].k === 'n' && W[i + 1].k === 'a') { [W[i], W[i + 1]] = [W[i + 1], W[i]]; i++; } let s = W.map(x => x.t).filter(Boolean).join(' ').replace(/\s+([,.;:!?%)])/g, '$1').replace(/[¿¡]\s*/g, '').replace(/\bof of\b/g, 'of').replace(/\u034f/g, '').trim(); return cap(s); };
  const one = (s, from, to) => { const a = LN.indexOf(from), b = LN.indexOf(to); if (a < 0 || b < 0) return null; const k = norm(s); const end = (s.match(/[.!?]+\s*$/) || [''])[0].trim(); const fin = r => end && !/[.!?।]$/.test(r) ? r + (to === 'hi' && end === '.' ? '।' : end) : !end ? r.replace(/[.।]$/, '') : r;
    const i = WHOLE[a].get(k); if (i !== undefined && S[i][b]) return fin(S[i][b]); for (const t of TPL) { if (t.j !== a || !S[t.i][b]) continue; const m = k.match(t.re); if (!m) continue; const raw = s; const v = {}; t.keys.forEach((x, n) => { const q = m[n + 1].replace(/^the /, ''); const p = low(raw).indexOf(q); v[x] = p >= 0 ? raw.substr(p, q.length) : q; if (x === 'n') v[x] = numIn(v[x], a, b); if (x === 'd') v[x] = dateIn(v[x], a, b); }); return fin(S[t.i][b].replace(/\{([pcnd])\}/g, (m0, x) => v[x] || '')); } return null; };
  /* translate(text, language, from?): known texts exactly, everything else by dictionary. A language that is not known gives the text back */
  L.translate = (text, lang, from0) => { const to = L.langOf(lang); const t = String(text ?? ''); if (!t.trim()) return t; const from = from0 || L.lang(t); if (!to) return t; if (from === to) return t; if (!LN.includes(to) || !LN.includes(from)) { const WW = { ja: [['hello', 'こんにちは'], ['thank you', 'ありがとうございます'], ['good morning', 'おはようございます'], ['how are you', 'お元気ですか']], zh: [['hello', '你好'], ['thank you', '谢谢'], ['good morning', '早上好'], ['how are you', '你好吗']], ar: [['hello', 'مرحبا'], ['thank you', 'شكرا']], ru: [['hello', 'Привет'], ['thank you', 'Спасибо']], ko: [['hello', '안녕하세요'], ['thank you', '감사합니다']], nl: [['hello', 'Hallo'], ['thank you', 'Dank je']], th: [['hello', 'สวัสดี'], ['thank you', 'ขอบคุณ']], mr: [['hello', 'नमस्कार'], ['thank you', 'धन्यवाद'], ['how are you', 'तुम्ही कसे आहात?']], ta: [['hello', 'வணக்கம்'], ['thank you', 'நன்றி']], te: [['hello', 'నమస్కారం'], ['thank you', 'ధన్యవాదాలు']] }[to]; const h = (WW || []).find(x => norm(t) === x[0]); return h ? h[1] : t; }
    let code = false; return t.split('\n').map(full => {
      if (/^\s*(?:```|~~~)/.test(full)) { code = !code; return full; } if (code || !/\p{L}/u.test(full) || /^\s*%\w+\s*$/.test(full)) return full; if (/^\s*\|.*\|\s*$/.test(full)) return full.split('|').map(x => x.trim() ? ` ${L.translate(x.trim(), lang, from)} ` : x).join('|');
      // code, links and marks of Markdown stay as they are
      const keep = []; const mag = (/^\s*%\w+\s+(?=\S)/.exec(full) || [''])[0]; const line = full.slice(mag.length).replace(/`[^`]+`|\]\([^)\s]+\)|https?:\/\/[^\s)]+|@\[[^\]]+\]|[A-Za-z]\w*(?:[._]\w+)+(?!\w)/g, x => { keep.push(x); return String.fromCharCode(0xe100 + keep.length - 1); }).replace(from === 'en' ? /\b(?:(\d{1,2})(?:st|nd|rd|th)? )?(January|February|March|April|May|June|July|August|September|October|November|December)(?: (\d{1,2})(?:st|nd|rd|th)?,)? (\d{4})\b/g : /(?!)/g, (x, d1, mo, d2, y) => { const b = LN.indexOf(to); const n = MONTHS[0].indexOf(low(mo)); const m2 = b > 0 ? MONTHS[b][n] : mo; const d = d1 || d2; const de2 = to === 'es' || to === 'pt' ? ' de ' : ' '; keep.push(b < 1 ? x : `${d ? d + (to === 'de' ? '.' : '') + de2 : ''}${m2}${de2}${y}`); return String.fromCharCode(0xe100 + keep.length - 1); }).replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '\ue080$1\ue081').replace(/(^|\s)\*(\S(?:[^*]*\S)?)\*(?=[\s.,;:!?]|$)/g, '$1\ue082$2\ue083'); const back = x => mag + x.replace(/\ue080 ?/g, '**').replace(/ ?\ue081/g, '**').replace(/\ue082 ?/g, '*').replace(/ ?\ue083/g, '*').replace(/ ?([\ue100-\uefff])/g, (m, c) => (/^ /.test(m) && !/^\]/.test(keep[c.charCodeAt(0) - 0xe100]) ? ' ' : '') + keep[c.charCodeAt(0) - 0xe100]); const r = back(trLine(line)); return to === 'de' ? r.replace(/\b([Ii])n (?=(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?!\p{L}))/gu, '$1m ').replace(/\bvon (?=\d{1,2}\. \p{Lu})/gu, 'vom ') : to === 'fr' ? r.replace(/\bdans (?=(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?!\p{L}))/gu, 'en ').replace(/\bde (?=\d{1,2} (?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre))/g, 'du ') : to === 'it' ? r.replace(/\bin (?=(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b)/g, 'a ').replace(/\bda (?=\d{1,2} (?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic))/g, "dell'").replace(/dell'(?=(?:[2-79]|[1-3]\d|10)\b)/g, 'del ') : to === 'es' ? r.replace(/\bde (?=\d{1,2} de )/g, 'del ') : r; }).join('\n');
    function trLine(line) { if (!line.trim()) return line; const whole = one(line.trim(), from, to); if (whole) return whole; const lead = (line.match(/^\s*(?:#{1,6}\s+|>\s+|(?:[-*•+]\s+|\d+[.)]\s+)(?:\[[ x]\]\s+)?)?/) || [''])[0]; const body = line.slice(lead.length); const P = L.sentences(body); const res = []; for (let i = 0; i < P.length; i++) { let hit = null; for (let n = Math.min(3, P.length - i); n > 0 && !hit; n--) { hit = one(P.slice(i, i + n).join(' '), from, to); if (hit) i += n - 1; } if (hit) { res.push(hit); continue; } const en = from === 'en' ? P[i] : (one(P[i], from, 'en') || toEnglish(P[i], from)); res.push(to === 'en' ? en : one(en, 'en', to) || fromEn(en, to)); } return lead + res.join(' '); } };
  /* ---------- slips of the keyboard: a word that no text here knows and that becomes a known word with one letter more, one less or two letters swapped ---------- */
  const COMMON = 'against latest weight preview review story stories colour color lighter heavier companion custom consent upload download comment compare evaluate resource exchange rename online missed reader appear register predict context enable manage scale reminder player partner joined updated filled marker header duration release concurrency backlog masking string reason heading booking action reading ending others deliver during related describe wording course store internet better meaning parsing logged rebase really notebook dataset warehouse schedule trigger cluster catalog schema column statement analysis average amount revenue transaction customer supplier bakery product country department company calculate condition function variable parameter environment dependency experiment endpoint gateway policy permission across enter prefer clause email deprecation spending raise mount height stale redact flavor pending though media ring photo facet vending dinner float assert form cloudy font factual blink compliant whereas latter orange robot catch trail stdio halving clock neutral thorough timeline strand lease slide awaiting seeking arise equality openapi seeding seed elect emerging border surge threat breach compete sport suite ollama whether evening morning weather winter summer brother mother father sister bread bakery coffee dough tasty friendly waiting street garden kitchen window dollar cheese butter chocolate vanilla thought forum spot favor favour zorder';
  let VOC = null; const voc = () => { if (VOC) return VOC; VOC = { w: new Map(), s: new Set() }; const add = t => (String(t).match(/[A-Za-z]+/g) || []).forEach(x => { const k = low(x); VOC.w.set(k, (VOC.w.get(k) || 0) + 1); VOC.s.add(L.stem(k)); }); add(JSON.stringify(L.KB)); add(JSON.stringify(L.CODE.map(x => x[2]))); S.forEach(r => add(r[0])); [...EN.keys()].forEach(add); add(COMMON); return VOC; };
  const ENDS = [[/ies$/, 'y'], [/(?:e?s|e?d|ing|e?rs?|ors?|ly|ment|ments|ions?|ness|able|al|ful|less|est|ity|ive|ance|ence)$/, ''], [/(?:es|ed|ing|ers?|ors?|ions?|able|ive|ance|ence)$/, 'e'], [/([b-z])\1(?:ed|ing|ers?|est)$/, '$1'], [/(?:ations?|ating|ated|ators?|ates?)$/, 'ate'], [/^(?:un|re|pre|non|over|under|out|sub|dis|mis|inter|super|multi|auto|up|down|back|co|self)/, '']]; const MORE = ['', 's', 'es', 'd', 'ed', 'ing', 'r', 'er', 'ers', 'ly', 'ion', 'ions', 'ment', 'al', 'y'];
  const near = (V, w) => MORE.some(x => !(x[0] === 's' && /s$/.test(w)) && V.w.has(w + x)) || /e$/.test(w) && ['ing', 'ion', 'able', 'or'].some(x => V.w.has(w.slice(0, -1) + x)); const known = (V, w) => near(V, w) || V.s.has(L.stem(w)) || ENDS.some(([re, x]) => { const b = w.replace(re, x); return b !== w && b.length > 2 && (near(V, b) || V.s.has(L.stem(b))) && !(x === '$1' && V.w.has(b + w.slice(b.length + 1))); });
  L.slip = w0 => {
    const w = low(w0); const V = voc(); if (w.length < 5 || known(V, w)) return ''; const C = new Map(); const see = c => { const n = V.w.get(c) || /s$/.test(c) && /s$/.test(w) && V.w.get(c.slice(0, -1)) || 0; if (n) C.set(c, n); };
    for (let i = 0; i <= w.length; i++) { for (let k = 97; k < 123; k++) see(w.slice(0, i) + String.fromCharCode(k) + w.slice(i)); if (i < w.length) see(w.slice(0, i) + w.slice(i + 1)); if (i < w.length - 1) see(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)); }
    const T = [...C].filter(([c]) => c.length > 4).sort((a, b) => b[1] - a[1]); return T.length && (T.length < 2 || T[0][1] >= 3 * T[1][1]) ? T[0][0] : '';
  };
  L.LN = LN; L.knows = w => known(voc(), low(w)); // is this an English word that the model has seen (so hardly the name of a person)?
})(typeof DXLM !== 'undefined' ? DXLM : require('./dbx-llm.js'));
