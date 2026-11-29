// Czech content of /soukromi: the full privacy policy, transcribed from
// docs/legal/zasady-ochrany-osobnich-udaju.cs.md (version 10, effective
// 2026-11-29; the version history section tracks the changes).
// Edit wording there first, then mirror it here; page.tsx only picks a
// locale. The one interactive element is the consent button in section 12.

import {
  Baby,
  BarChart3,
  Bot,
  Building2,
  Cookie,
  Database,
  Eye,
  FileClock,
  Gavel,
  Globe,
  History,
  Hourglass,
  Inbox,
  Lock,
  Mail,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
} from 'lucide-react'
import { analyticsEnabled } from '@/lib/consent'
import { Callout, HelpShell, List, Section } from '../napoveda/ui'
import { PrivacySettingsLink } from '../components/PrivacySettingsLink'

const link = 'text-primary underline underline-offset-2'

export default function PrivacyContentCs() {
  return (
    <HelpShell
      isHub
      icon={<ShieldCheck size={44} className="text-primary-light" />}
      title="Zásady zpracování osobních údajů"
      lead="Služba zicha.travel · Účinnost od 29. 11. 2026 (verze 10)"
    >
      <div className="flex flex-col gap-6">
        <Section id="spravce" title="1. Kdo je správce" icon={<UserCog size={20} />}>
          <p>
            Správcem vašich osobních údajů je Vojtěch Zicha (dále „my“). Se vším, co se týká
            vašich údajů, se na nás obraťte na adrese{' '}
            <a href="mailto:mail@vojtechzicha.com" className={link}>
              mail@vojtechzicha.com
            </a>
            . Odpovídáme nejpozději do jednoho měsíce.
          </p>
          <p>
            Správci jednotlivých chat (lidé, kteří v administraci zakládají výlety a zapisují
            účastníky) zpracovávají údaje podle našich pokynů a těchto zásad. Nejsou samostatnými
            správci; odpovědnost vůči vám neseme my.
          </p>
        </Section>

        <Section
          id="sluzba"
          title="2. K čemu služba slouží a čí údaje zpracováváme"
          icon={<Users size={20} />}
        >
          <p>
            zicha.travel je soukromá, bezplatná aplikace pro party přátel a rodin, které spolu
            jezdí na chaty a chtějí si férově rozdělit společné výdaje. Není to veřejná služba:
            chatu založí její správce a účastníky do ní zapíše sám. Jedinou výjimkou je fáze
            plánování: dokud parta hlasuje o termínu a ubytování, můžete se k výletu přidat sami
            hlasovacím formulářem.
          </p>
          <p>Zpracováváme údaje čtyř skupin lidí:</p>
          <List
            items={[
              <>
                <strong>účastníci výletu</strong>, které do systému zapsal správce chaty. Většina
                z nich nemá účet a mnozí o zápisu ani nevěděli, dokud jim to správce chaty
                neřekl. Právě proto existuje kapitola 5,
              </>,
              <>
                <strong>přihlášení uživatelé</strong>, tedy lidé s účtem (účastníci, kteří si
                účet nechali založit, nárokovali si své jméno přes „To jsem já“, nebo se přidali
                hlasováním při plánování výletu),
              </>,
              <>
                <strong>správci chat</strong> a administrátoři webu,
              </>,
              <>
                <strong>návštěvníci</strong> stránek, i nepřihlášení.
              </>,
            ]}
          />
        </Section>

        <Section id="udaje" title="3. Jaké údaje zpracováváme" icon={<Database size={20} />}>
          <p>
            <strong>O účastnících:</strong> jméno a jeho české tvary pro skloňování, e-mail
            (pokud ho správce chaty zadal), číslo bankovního účtu nebo IBAN pro vyrovnání, údaj,
            zda s sebou má zvíře, vazbu „platí za něj někdo jiný“ (typicky rodič za dítě),
            přiřazení k pokoji a posteli, místo v autě nebo spoji veřejné dopravy, podíly na
            výdajích, zálohy a vratky, členství ve společném účtu a výsledné vyrovnání (kdo komu
            kolik dluží). Pokud se o podobě výletu hlasovalo, patří sem i hlas: které termíny
            účastníkovi vyhovují a která ubytování se mu líbí, případně i ubytování, které sám
            navrhl.
          </p>
          <p>
            <strong>O přihlášených uživatelích navíc:</strong> e-mail účtu, čas posledního
            přihlášení, při přihlášení přes Microsoft, Google nebo Apple identifikátor a e-mail
            z vašeho účtu u zvoleného poskytovatele, výdaje, které jste zadali, a žádosti o
            propojení se jménem účastníka včetně
            případného důvodu zamítnutí.
          </p>
          <p>
            <strong>Účtenky:</strong> k výdaji lze nahrát fotku nebo PDF účtenky. Účtenka může
            mimoděk obsahovat i další údaje (položky nákupu, část čísla karty, adresu prodejny).
            Nahrávejte jen účtenky ke společným výdajům; nepatří sem doklady se zdravotními nebo
            jinak citlivými položkami.
          </p>
          <p>
            <strong>Nákupní seznam:</strong> pokud má chata zapnutý společný nákup, ukládáme
            položky, které do něj přihlášení účastníci přidají: název, množství, poznámku, pro
            koho položka je a kdo ji zapsal, případně vybraný produkt z Rohlíku s cenou a
            obrázkem. Když pokladník propojí svůj účet na Rohlíku, ukládáme šifrovaně přístupové
            tokeny k tomuto propojení. Heslo k Rohlíku nevidíme.
          </p>
          <p>
            <strong>Objednávka piva:</strong> pokud má chata zapnutou objednávku sudového piva,
            ukládáme sudy (případně i výčep), které do ní přihlášení účastníci vyberou z ceníku
            obchodu: pivo, velikost sudu, cenu podle ceníku, počet, poznámku, pro koho sud je a
            kdo ho zapsal. Obchodu nic neposíláme, objednávku mu předá pokladník sám.
          </p>
          <p>
            <strong>Kdo se skládá:</strong> u nákupního seznamu i objednávky piva ukládáme, kdo se
            na kterou položku (nebo na celý seznam) neskládá a kdo to nastavil. Po uzavření seznamu
            z něj vznikne výdaj ve vyúčtování, rozdělený podle toho, kdo se na co skládá.
          </p>
          <p>
            <strong>Propojení s Claude:</strong> pokud si ke svému účtu připojíte asistenta
            Claude (<a href="#ai" className={link}>kapitola 15</a>), ukládáme, která aplikace je
            připojená, jaký přístup jste jí dali (jen čtení, nebo i úpravy), kdy jste ji připojili
            a kdy ji naposledy použila. Přístupové klíče ukládáme jen jako otisk (hash), ne v
            čitelné podobě. Každou změnu, kterou Claude za vás udělá, zapisujeme do záznamu změn:
            co se změnilo a jak záznam vypadal před změnou a po ní.
          </p>
          <p>
            <strong>O návštěvnících:</strong> technické záznamy o požadavcích (IP adresa v
            provozních lozích hostingu), cookies popsané v kapitole 11 a anonymní statistiky
            popsané v kapitole 12. U veřejných formulářů (přihlášení, žádost o propojení)
            zpracovává Cloudflare Turnstile signály prohlížeče kvůli ochraně před roboty.
          </p>
          <p>
            Nezpracováváme záměrně žádné zvláštní kategorie údajů (zdraví, vyznání a podobně) a
            nechceme je ani na účtenkách.
          </p>
        </Section>

        <Section
          id="zaklad"
          title="4. Proč údaje zpracováváme a na jakém základě"
          icon={<Scale size={20} />}
        >
          <p>
            <strong>Společné vyúčtování výletu.</strong> Jména, podíly na výdajích, zálohy,
            bankovní spojení a vyrovnání zpracováváme proto, aby si parta mohla spravedlivě
            rozdělit náklady a poslat si peníze. U účastníků bez účtu je základem náš oprávněný
            zájem a oprávněný zájem celé party na funkčním společném vyúčtování (čl. 6 odst. 1
            písm. f GDPR). Proti tomuto zpracování můžete vznést námitku (kapitola 10).
          </p>
          <p>
            <strong>Organizace výletu.</strong> Rozdělení postelí, aut a spojů, program a seznam
            věcí zpracováváme ze stejného oprávněného zájmu: aby výlet proběhl. Ze stejného
            důvodu vedeme i nákupní seznam a objednávku piva. Propojení s Rohlíkem zapíná
            pokladník sám a může ho kdykoli zrušit.
          </p>
          <p>
            <strong>Vedení účtu.</strong> U přihlášených uživatelů je základem plnění smlouvy,
            tedy{' '}
            <a href="/podminky" className={link}>
              podmínek užití
            </a>{' '}
            (čl. 6 odst. 1 písm. b GDPR): bez e-mailu vám nepošleme přihlašovací odkaz a bez
            záznamu o vašich výdajích nefunguje pravidlo, že si je můžete sami upravit.
          </p>
          <p>
            <strong>Propojení s Claude.</strong> Připojení si zapínáte sami a kdykoli ho zrušíte.
            Připojení a jeho klíče zpracováváme k plnění smlouvy, stejně jako váš účet. Záznam
            změn vedeme z oprávněného zájmu: abyste vy i správce chaty mohli zpětně zjistit, co
            Claude změnil, a opravit to.
          </p>
          <p>
            <strong>E-maily.</strong> Posíláme jen provozní zprávy: přihlašovací odkazy,
            potvrzení hlasu při plánování výletu, upozornění správcům chaty na nové hlasy a
            navržená ubytování při plánování, rozhodnutí o žádostech o propojení, žádosti o potvrzení výdaje, který za
            vás zapsal někdo jiný, a pokladníkovi seznam věcí, které musí do košíku na Rohlíku
            přidat ručně, a shrnutí objednávky piva, když si o něj řekne. Žádný marketing.
          </p>
          <p>
            <strong>Statistiky.</strong> Anonymní měření návštěvnosti stojí na oprávněném zájmu
            vědět, jestli web funguje. Statistické cookies ukládáme jen s vaším souhlasem
            (§ 89 odst. 3 zákona č. 127/2005 Sb.), viz kapitola 12.
          </p>
          <p>
            <strong>Ochrana provozu.</strong> Provozní logy a ochranu formulářů před roboty
            opíráme o oprávněný zájem na zabezpečení služby.
          </p>
        </Section>

        <Section id="zdroj" title="5. Odkud údaje máme" icon={<Inbox size={20} />}>
          <p>
            Většinu údajů o účastnících nezadáváte vy, ale správce vaší chaty, který vás zná a
            výlet organizuje. Podle čl. 14 GDPR máte právo se o tom dozvědět. Řešíme to takto:
            správce chaty se v{' '}
            <a href="/podminky" className={link}>
              podmínkách užití
            </a>{' '}
            zavazuje, že vám při zapsání pošle odkaz na tyto zásady (typicky ve skupinové
            konverzaci party), a odkaz na ně je v patičce každé stránky webu. Pokud si myslíte,
            že vás někdo zapsal neprávem, napište nám a záznam prověříme.
          </p>
          <p>
            Údaje o přihlášených uživatelích, a také o účastnících, kteří se přidali sami
            hlasováním při plánování výletu, pocházejí od nich samotných, případně z jejich účtu
            u Microsoftu, Googlu nebo Applu, pokud se přes něj přihlásí.
          </p>
        </Section>

        <Section id="viditelnost" title="6. Kdo vaše údaje vidí" icon={<Eye size={20} />}>
          <p>
            Stránka chaty je dostupná každému, kdo zná její adresu. Počítáme s tím, že adresu si
            parta posílá mezi sebou; stránky ale nejsou nijak tajné. Pro vyhledávače platí
            rozdělení: domovská stránka a základní informace o výletu, které nenesou žádná
            jména, indexované být mohou; záložky se jmény a financemi (Organizace, Účastníci,
            Finance, Přehled) označujeme tak, aby je vyhledávače neindexovaly.
          </p>
          <p>
            Bez přihlášení návštěvník s odkazem vidí: název a termín výletu, jména účastníků,
            program, rozdělení postelí a aut, výdaje a jejich částky, zálohy, výsledné vyrovnání
            (kdo komu kolik posílá) a platební údaje pokladníka, aby fungovalo placení QR kódem.
            Detail financí účastníka, jehož účet už byl použit k přihlášení, se nepřihlášeným
            nezobrazuje: jedno přihlášení je tedy způsob, jak svůj rozpis a zůstatek schovat.
            Jméno u výletu zůstává v obou případech.
          </p>
          <p>
            Nákupní seznam a objednávka piva jsou vidět stejně jako program nebo rozdělení
            postelí, včetně toho, pro koho položka je. Přidávat do nich a upravovat je mohou jen
            přihlášení účastníci dané chaty. Kdo se na co neskládá, vidí jen přihlášení;
            nepřihlášení vidí jen počet.
          </p>
          <p>
            Bez přihlášení naopak nikdy není vidět: bankovní spojení kohokoli kromě pokladníka,
            účtenky, e-mailové adresy, sekce „Klíče a Wi-Fi“, výdaje čekající na potvrzení,
            soukromé výdaje a hlasy z plánování výletu (kdo se přidal, co komu vyhovuje a kdo které ubytování
            navrhl); hlasy
            vidí jen přihlášení účastníci dané chaty a její správci.
            Bankovní spojení účastníka vidí jen on sám (přes svůj účet), přihlášený pokladník a
            správci dané chaty; pokladníkovo bankovní spojení je veřejné, protože bez něj by
            nefungovalo anonymní vyrovnání (pokladník s tím svou rolí počítá). Účtenky vidí jen
            přihlášení uživatelé.
          </p>
          <p>
            Soukromý výdaj (dárek nebo překvapení) je přísnější výjimka: vidí ho jen jeho plátce,
            účastníci jeho rozdělení a superadministrátor webu. Nevidí ho ani správci chaty, ani
            pokladník, pokud v rozdělení sami nejsou. Protože se takový výdaj platí přímo plátci,
            zobrazuje se členům jeho rozdělení bankovní spojení plátce; založením soukromého
            výdaje s tím plátce počítá.
          </p>
          <p>
            Přihlášený uživatel si může ke svému účtu připojit asistenta Claude (
            <a href="#ai" className={link}>kapitola 15</a>). Claude pak vidí totéž co on na webu,
            nic navíc: soukromé výdaje, cizí bankovní spojení nebo finance zamčených účastníků jen
            tehdy, když je vidí i ten uživatel. Co si Claude přečte, odchází k firmě Anthropic,
            kterou si uživatel sám vybral. Pokud s ním jedete na výlet, může se tam dostat i vaše
            jméno a částky, které vidí.
          </p>
          <p>
            Správci chaty vidí všechny údaje své chaty. My jako provozovatel máme přístup ke
            všemu, ale používáme ho jen k provozu, podpoře a plnění těchto zásad.
          </p>
        </Section>

        <Section
          id="zpracovatele"
          title="7. Kdo údaje zpracovává za nás"
          icon={<Building2 size={20} />}
        >
          <p>Provoz služby zajišťují tito zpracovatelé a příjemci:</p>
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold">Kdo</th>
                  <th className="py-2 pr-4 font-semibold">Co u něj probíhá</th>
                  <th className="py-2 font-semibold">Kde</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Supabase</td>
                  <td className="py-2.5 pr-4">databáze a úložiště souborů včetně účtenek</td>
                  <td className="py-2.5">EU</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Vercel</td>
                  <td className="py-2.5 pr-4">hosting webu, provozní logy s IP adresami</td>
                  <td className="py-2.5">EU/USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Resend</td>
                  <td className="py-2.5 pr-4">rozesílání e-mailů (adresy a obsah zpráv)</td>
                  <td className="py-2.5">USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">PostHog</td>
                  <td className="py-2.5 pr-4">anonymní statistiky návštěvnosti</td>
                  <td className="py-2.5">EU (Frankfurt)</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Cloudflare</td>
                  <td className="py-2.5 pr-4">
                    ochrana veřejných formulářů před roboty (Turnstile)
                  </td>
                  <td className="py-2.5">EU/USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Microsoft</td>
                  <td className="py-2.5 pr-4">
                    přihlášení přes Microsoft účet, pokud ho použijete
                  </td>
                  <td className="py-2.5">EU/USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Google</td>
                  <td className="py-2.5 pr-4">
                    přihlášení přes Google účet, pokud ho použijete
                  </td>
                  <td className="py-2.5">EU/USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Apple</td>
                  <td className="py-2.5 pr-4">
                    přihlášení přes Apple účet, pokud ho použijete
                  </td>
                  <td className="py-2.5">EU/USA</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">Paylibo</td>
                  <td className="py-2.5 pr-4">
                    generování platebního QR kódu u vyrovnání: číslo účtu příjemce, částka a
                    zpráva platby, plus IP adresa a prohlížeč každého, kdo si QR zobrazí
                  </td>
                  <td className="py-2.5">EU (ČR)</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">Rohlík.cz (Velká Pecka s.r.o.)</td>
                  <td className="py-2.5 pr-4">
                    jen když pokladník propojí svůj účet: hledané názvy zboží a seznam produktů s
                    množstvím, které vložíme do jeho košíku. Jména ani e-maily účastníků
                    neposíláme. Objednávka a platba probíhají přímo na Rohlíku podle jeho
                    podmínek; pro účet pokladníka je Rohlík samostatným správcem
                  </td>
                  <td className="py-2.5">EU (ČR)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Váš prohlížeč navíc při zobrazení předpovědi počasí u výletu stahuje data ze služby
            Open-Meteo (ta se dozví vaši IP adresu, žádné vaše údaje jí neposíláme). Přihlášeným
            návštěvníkům stránka výletu ukazuje i náhledy fotek ze sdíleného alba na Google
            Fotkách; ty prohlížeč stahuje přímo od Googlu, který se přitom dozví vaši IP adresu.
            Obrázky produktů v nákupním seznamu stahuje prohlížeč přímo od Rohlíku (
            <span className="font-mono text-[13px]">cdn.rohlik.cz</span>), který se tak také dozví
            vaši IP adresu. Mapu ubytování při plánování výletu skládáme z dlaždic OpenStreetMap,
            které prohlížeč stahuje přímo ze serverů nadace OpenStreetMap; ta se tak dozví vaši IP
            adresu. Odkazy na Google Kalendář, Google Mapy a Mapy.com otevíráte sami.
          </p>
          <p>
            Anthropic, provozovatel asistenta Claude, v tabulce schválně není: nepracuje pro nás.
            Když si Claude připojíte, předáváte mu údaje vy, podle svých podmínek u Anthropicu (
            <a href="#ai" className={link}>kapitola 15</a>).
          </p>
          <p>Údaje nikomu neprodáváme a nikomu je nepředáváme k reklamě.</p>
        </Section>

        <Section id="mimo-eu" title="8. Předávání mimo EU" icon={<Globe size={20} />}>
          <p>
            Data držíme v EU, kde to jde (databáze, soubory, statistiky). Někteří poskytovatelé
            (Vercel, Resend, Cloudflare, Microsoft, Google, Apple) jsou americké firmy;
            předání je kryto
            rozhodnutím Evropské komise o odpovídající ochraně (Data Privacy Framework),
            případně standardními smluvními doložkami. Podrobnosti ke konkrétnímu poskytovateli
            vám na vyžádání pošleme. Asistent Claude běží u americké firmy Anthropic; údaje mu
            ale předává uživatel, který si ho připojil, ne my (
            <a href="#ai" className={link}>kapitola 15</a>).
          </p>
        </Section>

        <Section id="uchovani" title="9. Jak dlouho údaje uchováváme" icon={<Hourglass size={20} />}>
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold">Údaje</th>
                  <th className="py-2 font-semibold">Jak dlouho</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">
                    záznam výletu (jména, program, výdaje, zálohy, vyrovnání)
                  </td>
                  <td className="py-2.5">po dobu provozu služby, jako společný archiv party</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">bankovní spojení účastníků</td>
                  <td className="py-2.5">smažeme do 12 měsíců od vyrovnání výletu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">účtenky</td>
                  <td className="py-2.5">smažeme do 12 měsíců od vyrovnání výletu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">
                    účet, který se 2 roky nepřihlásil (používání přes Claude se počítá jako
                    přihlášení)
                  </td>
                  <td className="py-2.5">smažeme včetně vazeb</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">žádosti o propojení včetně důvodu zamítnutí</td>
                  <td className="py-2.5">smažeme do 12 měsíců od rozhodnutí</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">hlasy z plánování výletu</td>
                  <td className="py-2.5">součást záznamu výletu, po dobu provozu služby</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">nákupní seznam a objednávka piva chaty</td>
                  <td className="py-2.5">součást záznamu výletu, po dobu provozu služby</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">
                    propojení pokladníka s Rohlíkem (šifrované tokeny)
                  </td>
                  <td className="py-2.5">do zrušení propojení, nejpozději se smazáním účtu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">
                    nepotvrzené hlasy z plánování (jméno, výběr, případně navržené ubytování, účet,
                    který je má potvrdit)
                  </td>
                  <td className="py-2.5">
                    smažeme do 12 měsíců od potvrzení, nejpozději do 12 měsíců od vyúčtování
                    výletu
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">přihlašovací odkazy (tokeny)</td>
                  <td className="py-2.5">platí 15 minut, poté jsou neplatné</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">propojení s Claude (aplikace, přístup, kdy připojena a použita)</td>
                  <td className="py-2.5">do odpojení; odpojené smažeme po 30 dnech, všechna se smazáním účtu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">přístupové klíče Claude</td>
                  <td className="py-2.5">přístupový klíč platí hodinu, obnovovací 60 dní a při každém použití se vymění</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">záznam změn přes Claude</td>
                  <td className="py-2.5">12 měsíců, nejpozději do smazání účtu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">odkaz k potvrzení hlasu z plánování</td>
                  <td className="py-2.5">
                    platí 7 dní; hlas sám nepropadá, uloží se při jakémkoli přihlášení
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">surové statistické události</td>
                  <td className="py-2.5">12 měsíců, poté jen souhrnná čísla</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">provozní logy hostingu</td>
                  <td className="py-2.5">krátkodobě, podle nastavení poskytovatele</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Smazání účtu ani bankovního spojení nemění spočítané vyúčtování: částky a podíly
            zůstávají, jen bez údajů, které už nejsou potřeba.
          </p>
        </Section>

        <Section id="prava" title="10. Vaše práva" icon={<Gavel size={20} />}>
          <p>
            Máte právo na přístup ke svým údajům (a jejich kopii), na opravu, na výmaz, na
            omezení zpracování, na přenositelnost a právo vznést námitku proti zpracování
            založenému na oprávněném zájmu. Nic z toho není podmíněno účtem: i účastník, kterého
            zapsal správce chaty, může napsat na{' '}
            <a href="mailto:mail@vojtechzicha.com" className={link}>
              mail@vojtechzicha.com
            </a>{' '}
            a my žádost vyřídíme nejpozději do měsíce. Totožnost si ověříme, abychom údaje
            nevydali někomu jinému.
          </p>
          <p>
            U výmazu je jedna mez: výlet je společný finanční záznam celé party. Vaše jméno a
            kontaktní údaje umíme odstranit nebo anonymizovat, ale zaplacené částky a podíly v
            součtech zůstat musí, jinak by přestalo sedět vyúčtování ostatních. O tom, co přesně
            jsme smazali, vás vyrozumíme.
          </p>
          <p>
            Smazaná data mohou po omezenou dobu přežívat v zálohách databáze; ze záloh je
            jednotlivě mazat neumíme, zálohy se ale samy přepisují.
          </p>
          <p>
            Pokud si myslíte, že s vašimi údaji nakládáme špatně, můžete podat stížnost u Úřadu
            pro ochranu osobních údajů, Pplk. Sochora 27, 170 00 Praha 7,{' '}
            <a
              href="https://www.uoou.gov.cz"
              target="_blank"
              rel="noopener noreferrer"
              className={link}
            >
              www.uoou.gov.cz
            </a>
            . Budeme rádi, když napíšete nejdřív nám.
          </p>
        </Section>

        <Section
          id="cookies"
          title="11. Cookies a další data v prohlížeči"
          icon={<Cookie size={20} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold">Cookie</th>
                  <th className="py-2 pr-4 font-semibold">K čemu slouží</th>
                  <th className="py-2 pr-4 font-semibold">Platnost</th>
                  <th className="py-2 font-semibold">Souhlas</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">payload-token</td>
                  <td className="py-2.5 pr-4">drží vaše přihlášení</td>
                  <td className="py-2.5 pr-4">
                    1 rok, obnovuje se při každém použití webu (2 h pro správce)
                  </td>
                  <td className="py-2.5">nezbytná pro přihlášení</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">zt_consent</td>
                  <td className="py-2.5 pr-4">pamatuje si vaši volbu v liště souhlasu</td>
                  <td className="py-2.5 pr-4">12 měsíců</td>
                  <td className="py-2.5">nezbytná, je sama záznamem souhlasu</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">NEXT_LOCALE</td>
                  <td className="py-2.5 pr-4">pamatuje si zvolený jazyk</td>
                  <td className="py-2.5 pr-4">12 měsíců</td>
                  <td className="py-2.5">nezbytná, ukládá se po vaší volbě v patičce</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">oauth-state</td>
                  <td className="py-2.5 pr-4">
                    náhodný bezpečnostní kód, který chrání přihlášení přes Microsoft, Google
                    nebo Apple před podvržením
                  </td>
                  <td className="py-2.5 pr-4">10 minut</td>
                  <td className="py-2.5">nezbytná</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">oauth-return-to</td>
                  <td className="py-2.5 pr-4">
                    drží návratovou adresu během přihlášení přes Microsoft, Google nebo Apple
                  </td>
                  <td className="py-2.5 pr-4">10 minut, jen po dobu přihlašování</td>
                  <td className="py-2.5">nezbytná</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">rohlik-oauth-state</td>
                  <td className="py-2.5 pr-4">
                    chrání propojení pokladníkova účtu s Rohlíkem před podvržením a drží návratovou
                    adresu
                  </td>
                  <td className="py-2.5 pr-4">10 minut, jen po dobu propojování</td>
                  <td className="py-2.5">nezbytná</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">oauth-vote-intent</td>
                  <td className="py-2.5 pr-4">
                    drží váš hlas z plánování (jméno, termíny, chalupy, případně navržené
                    ubytování) během přihlášení přes Microsoft, Google nebo Apple, které jste
                    spustili z hlasovacího formuláře
                  </td>
                  <td className="py-2.5 pr-4">10 minut, jen po dobu přihlašování</td>
                  <td className="py-2.5">nezbytná</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">zt_login_evt</td>
                  <td className="py-2.5 pr-4">
                    jednorázová značka „přihlášení proběhlo“ pro statistiky, hned se maže
                  </td>
                  <td className="py-2.5 pr-4">sekundy</td>
                  <td className="py-2.5">nezbytná technická</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[13px]">ph_*</td>
                  <td className="py-2.5 pr-4">
                    stabilní anonymní identifikátor pro statistiky
                  </td>
                  <td className="py-2.5 pr-4">12 měsíců</td>
                  <td className="py-2.5">
                    <strong>jen s vaším souhlasem</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Přihlašovací, jazyková a souhlasová cookie platí pro celý web včetně adres
            jednotlivých chat (např. <span className="font-mono text-[13px]">lipno.zicha.travel</span>
            ), takže jedno rozhodnutí platí všude a lišta se neptá na každé adrese znovu.
          </p>
          <p>
            Vedle cookies si stránka ukládá pár drobností do úložiště vašeho prohlížeče
            (localStorage). Zůstávají jen ve vašem zařízení, na server se neposílají a buď si
            pamatují vaši volbu, nebo slouží jen technickému chodu webu, proto nevyžadují
            souhlas:
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold">Klíč</th>
                  <th className="py-2 font-semibold">K čemu slouží</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">zt_theme</td>
                  <td className="py-2.5">zvolený tmavý nebo světlý režim</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">chata-overview-mode</td>
                  <td className="py-2.5">zvolené zobrazení přehledu (tabulka, nebo karty)</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">
                    chata-selected-participant-*
                  </td>
                  <td className="py-2.5">
                    čí finance jste si na dané chatě naposledy otevřeli, aby se záložka otevřela
                    stejně
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[13px]">zt_session_refreshed_at</td>
                  <td className="py-2.5">
                    kdy si web naposledy prodloužil vaše přihlášení, aby to nezkoušel při každém
                    načtení
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Se souhlasem se statistikami si PostHog ukládá svůj anonymní identifikátor kromě
            cookie i do localStorage (klíče{' '}
            <span className="font-mono text-[13px]">ph_*</span>); odvoláním souhlasu se maže
            obojí. Widget Turnstile na veřejných formulářích si může ve svém rámu na doméně
            Cloudflare ukládat vlastní technická data potřebná k rozpoznání robotů.
          </p>
          <p>
            Web se dá nainstalovat jako aplikace do telefonu. Prohlížeč si pak (stejně jako při
            běžné návštěvě) ukládá do své mezipaměti kopie naposledy otevřených stránek a dat,
            aby aplikace fungovala i bez připojení. I tahle mezipaměť zůstává jen ve vašem
            zařízení a smažete ji smazáním dat prohlížeče.
          </p>
        </Section>

        <Section id="mereni" title="12. Měření návštěvnosti" icon={<BarChart3 size={20} />}>
          <p>
            Zajímá nás jediné: jestli web funguje a jestli věci, které stavíme, někomu pomáhají.
            Sbíráme anonymní statistiky: návštěvy stránek a záložek, použití funkcí (někdo si
            otevřel přehled nebo QR kód) a technické chyby (že se něco nepodařilo uložit, nikdy
            ne co).
          </p>
          <p>
            Bez souhlasu s cookies k tomu slouží pseudonymní identifikátor, který se každý den
            mění; nejde z něj poznat, kdo jste, ani spojit dvě návštěvy v různých dnech. Když
            cookies povolíte, dostane váš prohlížeč stabilní anonymní identifikátor, díky
            kterému uvidíme i to, kde se rozdělaná akce zasekla. Pořád nevíme, kdo jste.
          </p>
          <p>
            Do statistik nikdy neposíláme jména, e-maily, čísla účtů, částky, obsah formulářů
            ani to, čí finance si zobrazujete; identifikátory účastníků se z adres před
            odesláním odstraňují. Statistiky se nikdy nespojují s vaším účtem; i přihlášení v
            nich vystupují jen jako anonymní návštěvník s hrubou rolí (návštěvník, účastník,
            správce). Nic se neměří v administraci ani na náhledových verzích webu.
          </p>
          <p>
            Souhlas můžete kdykoli odvolat nebo udělit tlačítkem „Nastavení soukromí“ v patičce
            každé stránky. Odvoláním se statistické cookies smažou.
          </p>
          {analyticsEnabled() ? (
            <PrivacySettingsLink
              className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[15px]
                         font-semibold text-white bg-primary hover:bg-primary-dark transition-colors"
            >
              <SlidersHorizontal size={16} />
              Otevřít nastavení soukromí
            </PrivacySettingsLink>
          ) : (
            <Callout>Měření návštěvnosti teď není zapnuté, takže není co nastavovat.</Callout>
          )}
        </Section>

        <Section id="deti" title="13. Děti" icon={<Baby size={20} />}>
          <p>
            Na výlety jezdí i děti, takže systém zná jejich jméno, postel, místo v autě a podíl
            na výdajích. Tyto údaje zadává rodič nebo správce chaty se souhlasem rodiče. Dětem
            účty nezakládáme; účet smí mít jen zletilá osoba. Bankovní spojení se u dětí
            nevyplňuje, platí za ně rodič.
          </p>
        </Section>

        <Section id="zabezpeceni" title="14. Zabezpečení" icon={<Lock size={20} />}>
          <p>
            Data přenášíme šifrovaně (HTTPS), přístup do administrace mají jen správci s
            vlastním přihlášením a krátkou platností přihlášení (2 hodiny), bankovní spojení a
            účtenky nejsou veřejně čitelné a veřejné formuláře chráníme před roboty a omezením
            počtu pokusů. Do aplikačních logů nezapisujeme osobní údaje. Databáze i soubory leží
            u poskytovatelů uvedených v kapitole 7 a jsou chráněny přístupovými klíči.
            Připojení asistenta Claude používá standard OAuth: klíče ukládáme jen jako otisky,
            připojení lze omezit jen na čtení a zrušit jedním tlačítkem na stránce{' '}
            <a href="/claude" className={link}>
              Propojení s Claude
            </a>
            .
          </p>
          <p>
            Kdyby přes to všechno došlo k úniku dat, který pro vás znamená riziko, ohlásíme ho
            Úřadu pro ochranu osobních údajů do 72 hodin a vás budeme přímo informovat, pokud je
            riziko vysoké.
          </p>
        </Section>

        <Section
          id="ai"
          title="15. Automatizované rozhodování a umělá inteligence"
          icon={<Bot size={20} />}
        >
          <p>
            Služba sama nepoužívá žádný systém umělé inteligence ve smyslu nařízení (EU)
            2024/1689 (akt o umělé inteligenci). Neprobíhá žádné automatizované rozhodování ani
            profilování ve smyslu čl. 22 GDPR: výpočet vyrovnání je prostá aritmetika podle
            zadaných podílů a stejná pravidla platí pro každého. Pokud bychom někdy sami nějakou
            funkci umělé inteligence přidali (třeba čtení účtenek), nejdřív aktualizujeme tyto
            zásady a dozvíte se to dřív, než se funkce zapne.
          </p>
          <h3 id="claude" className="font-semibold text-gray-900 pt-2 scroll-mt-24">
            Propojení s Claude
          </h3>
          <p>
            Přihlášený uživatel si může ke svému účtu připojit asistenta Claude od firmy
            Anthropic (odkaz{' '}
            <a href="/claude" className={link}>
              Propojení s Claude
            </a>{' '}
            v patičce). Claude pak s účtem pracuje jeho jménem: čte jen to, co uživatel vidí na
            webu, a pokud mu to uživatel povolí, dělá změny, které by mohl udělat i sám (třeba
            přidá výdaj nebo zapíše místo v autě). Žádná pravidla se tím neobcházejí a nic se
            nerozhoduje automaticky; každý krok zadává uživatel.
          </p>
          <p>
            Co si Claude přes připojení přečte, odchází k Anthropicu. Anthropic tu není náš
            zpracovatel. Je to služba, kterou si uživatel vybral sám, a údaje zpracovává podle
            podmínek, které s ní uživatel uzavřel. Anthropic je americká firma. Když se Clauda
            ptáte na výlet, posíláte mu i jména a částky ostatních, které vidíte, takže se ptejte
            jen na to, co potřebujete. Pokud chcete jen odpovědi, stačí přístup jen ke čtení.
          </p>
          <p>
            Připojení zrušíte kdykoli na stránce Propojení s Claude; smazáním účtu zaniknou
            všechna. Připojení, které 60 dní nepoužijete, vyprší samo.
          </p>
        </Section>

        <Section id="zmeny" title="16. Změny těchto zásad" icon={<History size={20} />}>
          <p>
            Když se zásady změní, zveřejníme novou verzi s datem účinnosti na této stránce; co
            se mezi verzemi změnilo, ukazuje kapitola 18. O podstatných změnách (nový příjemce
            údajů, nový účel, změna doby uchování) dáme vědět i na webu, u podstatného rozšíření
            zpracování e-mailem těm, kterých se týká.
          </p>
        </Section>

        <Section id="kontakt" title="17. Kontakt" icon={<Mail size={20} />}>
          <p>
            Vojtěch Zicha,{' '}
            <a href="mailto:mail@vojtechzicha.com" className={link}>
              mail@vojtechzicha.com
            </a>
            .
          </p>
        </Section>

        <Section id="historie" title="18. Historie verzí" icon={<FileClock size={20} />}>
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold">Verze</th>
                  <th className="py-2 pr-4 font-semibold">Účinnost</th>
                  <th className="py-2 font-semibold">Co se změnilo</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">10</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">29. 11. 2026</td>
                  <td className="py-2.5">
                    Navržení ubytování spolu s hlasem i bez přihlášení: navržené místo čeká s nepotvrzeným hlasem a do hlasování přibude až s jeho potvrzením; doplnění kapitol 9 a 11.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">9</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">29. 11. 2026</td>
                  <td className="py-2.5">
                    Navrhování ubytování při plánování výletu: kdo které ubytování navrhl a upozornění správcům chaty na nový návrh; doplnění kapitol 3, 4 a 6.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">8</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">29. 11. 2026</td>
                  <td className="py-2.5">
                    Mapa ubytování při plánování výletu: dlaždice mapy stahuje prohlížeč od
                    OpenStreetMap; doplnění kapitoly 7.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">7</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">14. 11. 2026</td>
                  <td className="py-2.5">
                    Propojení s Claude: připojení asistenta Claude k vlastnímu účtu, údaje o
                    připojení a záznam změn; Anthropic jako služba, kterou si vybírá uživatel;
                    doplnění kapitol 3, 4, 6, 7, 8, 9, 14 a 15.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">6</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">14. 10. 2026</td>
                  <td className="py-2.5">
                    Objednávka sudového piva: sudy a výčep, které účastníci vyberou z ceníku
                    obchodu, a shrnutí objednávky pro pokladníka; kdo se na co skládá a výdaj z
                    uzavřeného seznamu; doplnění kapitol 3, 4, 6 a 9.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">5</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">13. 10. 2026</td>
                  <td className="py-2.5">
                    Společný nákup: nákupní seznam chaty a jeho propojení s Rohlíkem přes účet
                    pokladníka; Rohlík jako nový příjemce, cookie{' '}
                    <span className="font-mono text-[13px]">rohlik-oauth-state</span> a doplnění
                    kapitol 3, 4, 6, 7, 9 a 11.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">4</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">30. 8. 2026</td>
                  <td className="py-2.5">
                    Nepotvrzené hlasy z plánování: hlas zadaný bez přihlášení čeká na potvrzení
                    jako samostatný záznam a uloží se při jakémkoli přihlášení; potvrzovací
                    e-mail, cookie <span className="font-mono text-[13px]">oauth-vote-intent</span> a
                    doplnění kapitol 4, 9 a 12.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">3</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">27. 8. 2026</td>
                  <td className="py-2.5">
                    Soukromé výdaje: nový typ výdaje viditelný jen jeho členům, doplnění kapitoly
                    6 včetně zobrazení bankovního spojení plátce členům jeho rozdělení.
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 pr-4">2</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">25. 8. 2026</td>
                  <td className="py-2.5">
                    Fáze plánování výletu: hlasování o termínu a ubytování jako nová kategorie
                    údajů, možnost přidat se k výletu hlasovacím formulářem a s tím spojené
                    doplnění kapitol 2, 3, 5, 6 a 9.
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4">1</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">16. 8. 2026</td>
                  <td className="py-2.5">První zveřejněná verze.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>Plné znění starší verze pošleme na vyžádání.</p>
        </Section>
      </div>
    </HelpShell>
  )
}
