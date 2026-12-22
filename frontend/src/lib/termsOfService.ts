import type { Language } from '../i18n';
import { CONTACT_EMAIL, type LegalDocument } from './legalDocument';

const pl: LegalDocument = {
  title: 'Regulamin Mealories',
  effectiveDate: 'Obowiązuje od 22 grudnia 2026',
  intro:
    'Ten regulamin określa zasady korzystania z Mealories (mealories.com i aplikacja na Androida). Zakładając konto, akceptujesz jego treść.',
  sections: [
    {
      title: '1. Kto świadczy usługę',
      paragraphs: [
        `Usługę świadczy Mealories. We wszystkich sprawach pisz na ${CONTACT_EMAIL}, po polsku lub angielsku. Pod tym adresem przyjmujemy też zgłoszenia dotyczące treści i pisma od organów.`,
      ],
    },
    {
      title: '2. Co oferuje Mealories',
      items: [
        'Wyliczanie dziennego zapotrzebowania na kalorie i makroskładniki.',
        'Plan posiłków, przepisy, produkty i listę zakupów.',
        'Import przepisów z tekstu, linku, zdjęć, zrzutów ekranu i plików PDF z pomocą sztucznej inteligencji.',
        'Powiadomienia, jeśli je włączysz.',
      ],
      closing: [
        'Korzystanie z Mealories jest bezpłatne.',
        'Potrzebujesz urządzenia z dostępem do internetu, aktualnej przeglądarki z włączoną obsługą JavaScript i plików cookie oraz adresu e-mail. Koszty połączenia z internetem zależą od Twojego operatora.',
      ],
    },
    {
      title: '3. Konto',
      items: [
        'Aby założyć konto, musisz mieć co najmniej 16 lat.',
        'Konto zakładasz adresem e-mail i hasłem albo przez Google. Umowa zostaje zawarta na czas nieokreślony, gdy utworzysz konto.',
        'Podaj adres e-mail, do którego masz dostęp, i nie udostępniaj nikomu danych logowania.',
        `Jeśli podejrzewasz, że ktoś korzysta z Twojego konta, ustaw nowe hasło przez „Nie pamiętasz hasła?” na ekranie logowania (przy logowaniu przez Google zabezpiecz konto Google) i napisz na ${CONTACT_EMAIL}.`,
      ],
    },
    {
      title: '4. Kalorie i zdrowie',
      paragraphs: [
        'Mealories podaje wartości szacunkowe, które nie są poradą medyczną ani dietetyczną. Wyliczenia opierają się na ogólnych wzorach i danych, które podajesz, więc Twoje rzeczywiste zapotrzebowanie może być inne.',
        'Wartości odżywcze i składy produktów pochodzą między innymi z otwartych baz danych, a przy imporcie część wartości może oszacować sztuczna inteligencja, dlatego mogą zawierać błędy. Jeśli masz alergię lub nietolerancję, zawsze sprawdź etykietę produktu.',
        'Zanim zmienisz dietę, porozmawiaj z lekarzem lub dietetykiem, zwłaszcza jeśli jesteś w ciąży, karmisz piersią, chorujesz, przyjmujesz leki albo zaburzenia odżywiania dotyczą Cię teraz lub dotyczyły w przeszłości.',
      ],
    },
    {
      title: '5. Import przepisów',
      items: [
        'Liczba importów w ciągu dnia jest ograniczona. Gdy import jest dostępny, liczbę pozostałych importów pokazuje ekran importu. Każdy przepis znaleziony w jednym materiale liczy się jako osobny import.',
        'Ograniczamy też liczbę nieudanych prób i łączną liczbę importów w całym serwisie. Po wyczerpaniu tych limitów import może być niedostępny do następnego dnia.',
        'Przepis odczytuje sztuczna inteligencja, która może się pomylić. Sprawdź składniki, ilości, wartości odżywcze i sposób przygotowania, zanim zapiszesz przepis.',
        'Importuj tylko materiały, z których możesz korzystać, i nie wysyłaj danych innych osób.',
      ],
    },
    {
      title: '6. Twoje treści i publiczne przepisy',
      paragraphs: [
        'Przepisy, zdjęcia i inne treści, które dodajesz, pozostają Twoje. Pozwalasz nam je przechowywać i wyświetlać bezpłatnie, tylko w zakresie potrzebnym do działania Mealories i tak długo, jak są w serwisie.',
        'Przepisy, które dodajesz, są prywatne. Jeśli udostępnimy publikowanie przepisów, to Ty zdecydujesz, które z nich będą publiczne. Publiczne przepisy widzą inni użytkownicy, którzy mogą je zapisać i dodać do swojego planu. Publikować wolno tylko teksty i zdjęcia, do których masz prawa.',
      ],
    },
    {
      title: '7. Czego nie wolno robić',
      items: [
        'Dodawać treści bezprawnych, obraźliwych, wprowadzających w błąd lub groźnych dla zdrowia.',
        'Naruszać praw autorskich, prywatności lub innych praw.',
        'Publikować reklam i spamu.',
        'Omijać limitów i zabezpieczeń, zakłócać działania serwisu lub masowo pobierać z niego danych.',
        'Korzystać z cudzego konta.',
      ],
    },
    {
      title: '8. Zgłaszanie treści i blokady',
      paragraphs: [
        `Jeśli widzisz treść, która narusza prawo lub ten regulamin, napisz na ${CONTACT_EMAIL}. Podaj nazwę przepisu lub link i powód zgłoszenia. Zgłoszenia sprawdza człowiek, a o decyzji poinformujemy Cię e-mailem.`,
        'Treść, która narusza prawo lub regulamin, możemy ukryć lub usunąć. Przy poważnych lub powtarzających się naruszeniach możemy też zablokować konto. Podamy Ci powód, chyba że zabrania tego prawo. Od decyzji możesz się odwołać, pisząc na ten sam adres.',
      ],
    },
    {
      title: '9. Działanie serwisu i odpowiedzialność',
      paragraphs: [
        'Dbamy o to, żeby Mealories działało bez przerw, ale awarie, prace techniczne lub problemy u dostawców mogą czasowo ograniczyć dostęp.',
        'Odpowiadamy na zasadach określonych w przepisach prawa. Ten regulamin nie ogranicza praw, które przysługują Ci jako konsumentowi, ani odpowiedzialności, której prawo nie pozwala wyłączyć.',
      ],
    },
    {
      title: '10. Reklamacje',
      paragraphs: [
        `Reklamację wyślij na ${CONTACT_EMAIL}. Opisz problem i podaj adres e-mail przypisany do konta. Odpowiemy w ciągu 14 dni.`,
        'Jeśli jesteś konsumentem i nie zgadzasz się z odpowiedzią, możesz skorzystać z bezpłatnej pomocy miejskiego lub powiatowego rzecznika konsumentów albo z pozasądowego rozwiązywania sporów. Informacje znajdziesz na stronie uokik.gov.pl. Możesz też skierować sprawę do sądu.',
      ],
    },
    {
      title: '11. Rezygnacja i usunięcie konta',
      paragraphs: [
        `Możesz zrezygnować w każdej chwili, bez podania przyczyny i bez kosztów. Konto usuniesz od razu w aplikacji: Więcej, Konto, Usuń konto. Możesz też napisać na ${CONTACT_EMAIL} z adresu przypisanego do konta, a usuniemy je w ciągu 30 dni. Umowa kończy się z chwilą usunięcia konta.`,
        'Usunięcia konta nie można cofnąć. Razem z nim znikają Twoje dane i prywatne przepisy. Publiczne przepisy i produkty zostają w aplikacji bez autora i bez zdjęć. Szczegóły, w tym czas przechowywania kopii zapasowych, opisuje polityka prywatności.',
        'Jako konsument możesz też odstąpić od umowy w ciągu 14 dni od założenia konta. Wystarczy wiadomość na ten sam adres.',
        'Jeśli zakończymy działanie Mealories, uprzedzimy Cię co najmniej 30 dni wcześniej.',
      ],
    },
    {
      title: '12. Zmiany regulaminu',
      paragraphs: [
        'Możemy zmienić regulamin, gdy zmieni się prawo, funkcje Mealories, dostawcy usług lub zasady bezpieczeństwa. O istotnych zmianach poinformujemy w aplikacji lub e-mailem co najmniej 14 dni przed ich wejściem w życie.',
        'Jeśli nie zgadzasz się na zmiany, możesz usunąć konto. Aktualna wersja jest zawsze dostępna na tej stronie.',
      ],
    },
    {
      title: '13. Dane osobowe i prawo',
      paragraphs: [
        'Zasady przetwarzania danych osobowych opisuje polityka prywatności.',
        'Do umowy stosuje się prawo polskie. Jeśli jesteś konsumentem i mieszkasz w innym kraju, zachowujesz ochronę, którą dają Ci bezwzględnie obowiązujące przepisy tego kraju.',
      ],
    },
  ],
};

const en: LegalDocument = {
  title: 'Mealories Terms of Service',
  effectiveDate: 'Effective from 22 December 2026',
  intro:
    'These terms set out the rules for using Mealories (mealories.com and the Android app). By creating an account, you accept them.',
  sections: [
    {
      title: '1. Who provides the service',
      paragraphs: [
        `The service is provided by Mealories. For any matter, write to ${CONTACT_EMAIL} in Polish or English. We also accept content reports and letters from authorities at this address.`,
      ],
    },
    {
      title: '2. What Mealories offers',
      items: [
        'Calculating your daily calorie and macronutrient needs.',
        'A meal plan, recipes, products and a shopping list.',
        'Importing recipes from text, links, photos, screenshots and PDF files with the help of artificial intelligence.',
        'Notifications, if you turn them on.',
      ],
      closing: [
        'Mealories is free to use.',
        'You need a device with internet access, an up-to-date browser with JavaScript and cookies turned on, and an email address. The cost of your internet connection depends on your provider.',
      ],
    },
    {
      title: '3. Your account',
      items: [
        'You must be at least 16 years old to create an account.',
        'You create an account with an email address and password or with Google. The agreement is concluded for an indefinite period when you create the account.',
        'Use an email address you have access to and do not share your sign-in details with anyone.',
        `If you suspect that someone is using your account, set a new password with "Forgot your password?" on the sign-in screen (if you use Google, secure your Google account) and write to ${CONTACT_EMAIL}.`,
      ],
    },
    {
      title: '4. Calories and health',
      paragraphs: [
        'Mealories gives estimates, which are not medical advice or dietary advice. The calculations are based on general formulas and the data you enter, so your actual needs may differ.',
        'Nutrition values and product ingredients come from sources such as open databases, and some values may be estimated by artificial intelligence during import, so they may contain errors. If you have an allergy or intolerance, always check the product label.',
        'Talk to a doctor or dietitian before changing your diet, especially if you are pregnant or breastfeeding, have a medical condition, take medication, or have or have had an eating disorder.',
      ],
    },
    {
      title: '5. Recipe import',
      items: [
        'The number of imports per day is limited. When import is available, the import screen shows how many imports you have left. Each recipe found in one piece of material counts as a separate import.',
        'We also limit failed attempts and the total number of imports across the service. When these limits are used up, import may be unavailable until the next day.',
        'Recipes are read by artificial intelligence, which can make mistakes. Check the ingredients, amounts, nutrition values and preparation steps before you save a recipe.',
        'Import only material you are allowed to use, and do not send other people\'s data.',
      ],
    },
    {
      title: '6. Your content and public recipes',
      paragraphs: [
        'The recipes, photos and other content you add remain yours. You allow us to store and display them free of charge, only as far as needed to run Mealories and for as long as they are in the service.',
        'The recipes you add are private. If we make publishing recipes available, you will decide which of yours are public. Public recipes are visible to other users, who can save them and add them to their plan. You may publish only text and photos you have the rights to.',
      ],
    },
    {
      title: '7. What is not allowed',
      items: [
        'Adding content that is illegal, offensive, misleading or dangerous to health.',
        'Infringing copyright, privacy or other rights.',
        'Publishing advertising or spam.',
        'Bypassing limits or security measures, disrupting the service or collecting data from it in bulk.',
        'Using someone else\'s account.',
      ],
    },
    {
      title: '8. Reporting content and restrictions',
      paragraphs: [
        `If you see content that breaks the law or these terms, write to ${CONTACT_EMAIL}. Include the recipe name or link and the reason for your report. A person reviews each report, and we will email you our decision.`,
        'We may hide or remove content that breaks the law or these terms. For serious or repeated violations, we may also block the account. We will tell you why, unless the law forbids it. You can appeal the decision by writing to the same address.',
      ],
    },
    {
      title: '9. Availability and liability',
      paragraphs: [
        'We work to keep Mealories running without interruptions, but failures, maintenance or problems with our providers may temporarily limit access.',
        'We are liable under the rules set by law. These terms do not limit your rights as a consumer or any liability that the law does not allow to be excluded.',
      ],
    },
    {
      title: '10. Complaints',
      paragraphs: [
        `Send complaints to ${CONTACT_EMAIL}. Describe the problem and include the email address linked to your account. We will reply within 14 days.`,
        'If you are a consumer and disagree with our reply, you can get free help from a municipal or district consumer ombudsman in Poland or use out-of-court dispute resolution. You can find more information at uokik.gov.pl. You can also take the matter to court.',
      ],
    },
    {
      title: '11. Leaving and deleting your account',
      paragraphs: [
        `You can stop using Mealories at any time, without giving a reason and at no cost. You can delete your account right away in the app: More, Account, Delete account. You can also write to ${CONTACT_EMAIL} from the email address linked to it, and we will delete it within 30 days. The agreement ends when the account is deleted.`,
        'Deleting an account cannot be undone. Your data and private recipes are deleted with it. Public recipes and products stay in the app without the author and without photos. The privacy policy explains the details, including how long backups are kept.',
        'As a consumer, you can also withdraw from the agreement within 14 days of creating your account. A message to the same address is enough.',
        'If we shut Mealories down, we will let you know at least 30 days in advance.',
      ],
    },
    {
      title: '12. Changes to these terms',
      paragraphs: [
        'We may change these terms when the law, Mealories features, our service providers or security rules change. We will tell you about important changes in the app or by email at least 14 days before they take effect.',
        'If you do not agree to the changes, you can delete your account. The current version is always available on this page.',
      ],
    },
    {
      title: '13. Personal data and governing law',
      paragraphs: [
        'The privacy policy explains how we process personal data.',
        'The agreement is governed by Polish law. If you are a consumer living in another country, you keep the protection given to you by the mandatory laws of that country.',
      ],
    },
  ],
};

const terms: Record<Language, LegalDocument> = { pl, en };

export function termsOfService(language: Language): LegalDocument {
  return terms[language];
}
