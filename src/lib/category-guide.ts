import type { Entry, Language } from './content';

const productNames: Record<string,string> = {java:'Java',jenkins:'Jenkins',jekyll:'Jekyll',jdk:'JDK',linux:'Linux',rust:'Rust',spring:'Spring',springboot:'Spring Boot'};
const categoryNames: Record<Language,Record<string,string>> = {
  en:{ai:'AI',architecture:'Architecture',blog:'Blog',dev:'Development',digest:'Digest','game-development':'Game development',security:'Security',troubleshooting:'Troubleshooting'},
  ko:{ai:'AI',architecture:'아키텍처',blog:'블로그',dev:'개발',digest:'다이제스트','game-development':'게임 개발',security:'보안',troubleshooting:'문제 해결'},
  'zh-CN':{ai:'人工智能',architecture:'软件架构',blog:'博客',dev:'开发',digest:'简报','game-development':'游戏开发',security:'安全',troubleshooting:'故障排查'},
  ja:{ai:'AI',architecture:'ソフトウェアアーキテクチャ',blog:'ブログ',dev:'開発',digest:'ダイジェスト','game-development':'ゲーム開発',security:'セキュリティ',troubleshooting:'トラブルシューティング'},
  de:{ai:'KI',architecture:'Softwarearchitektur',blog:'Blog',dev:'Entwicklung',digest:'Nachrichtenüberblick','game-development':'Spieleentwicklung',security:'Sicherheit',troubleshooting:'Fehlerbehebung'},
  fr:{ai:'IA',architecture:'Architecture logicielle',blog:'Blog',dev:'Développement',digest:'Revue d’actualité','game-development':'Développement de jeux',security:'Sécurité',troubleshooting:'Dépannage'},
  ru:{ai:'ИИ',architecture:'Архитектура ПО',blog:'Блог',dev:'Разработка',digest:'Дайджест','game-development':'Разработка игр',security:'Безопасность',troubleshooting:'Устранение неполадок'},
  es:{ai:'IA',architecture:'Arquitectura de software',blog:'Blog',dev:'Desarrollo',digest:'Resumen de noticias','game-development':'Desarrollo de videojuegos',security:'Seguridad',troubleshooting:'Solución de problemas'},
  hi:{ai:'एआई',architecture:'सॉफ़्टवेयर वास्तुकला',automation:'ऑटोमेशन',blog:'ब्लॉग','coding-test':'कोडिंग अभ्यास',dev:'डेवलपमेंट',digest:'समाचार सारांश','game-development':'गेम डेवलपमेंट',security:'सुरक्षा',tips:'सुझाव',troubleshooting:'समस्या निवारण'},
};
export function categoryName(term:string,lang:Language) {return categoryNames[lang][term] ?? productNames[term] ?? term;}

export interface CategoryGuide {
  label: string; title: string; description: string; intro: string;
  extra: string; home: string; categories: string;
  lang: Language; url: string; updatedAt: Date;
  eyebrow?: string; listAnchor?: string;
  sections: { id: string; title: string; description: string; entries: Entry[]; start: number }[];
  extras: Entry[]; ordered: Entry[];
}

export function categoryStructuredData(guide: CategoryGuide, site: URL): Record<string, unknown>[] {
  const url = new URL(guide.url, site).href;
  const listId = `${url}#${guide.listAnchor || "exercises"}`;
  return [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${url}#collection`,
      url, name: guide.title, description: guide.description, inLanguage: guide.lang,
      dateModified: guide.updatedAt.toISOString(), mainEntity: { '@id': listId } },
    { '@context': 'https://schema.org', '@type': 'ItemList', '@id': listId,
      numberOfItems: guide.ordered.length, itemListElement: guide.ordered.map((entry, index) => ({
        '@type': 'ListItem', position: index + 1, name: entry.title, url: new URL(entry.url, site).href,
      })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: guide.home, item: new URL(`/${guide.lang}/`, site).href },
      { '@type': 'ListItem', position: 2, name: guide.categories, item: new URL(`/${guide.lang}/categories/`, site).href },
      { '@type': 'ListItem', position: 3, name: guide.label, item: url },
    ] },
  ];
}
