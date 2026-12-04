// What a booking system leaves in a page: an address in a link, a script or an iframe.
// rank 1: a booking system on the operator's own site. 2: the operator's own web shop. 3: a marketplace listing.

export type Print = {
  engine: string;
  name: string;
  rank: 1 | 2 | 3;
  // Matched against the page source. The whole match is the address or the mark that was seen.
  re: RegExp;
  ids?: (html: string) => Record<string, string | string[]> | undefined;
};

const URL_END = `[^\\s"'<>\\\\)]*`;
const host = (h: string) => new RegExp(`https?://[a-z0-9.-]*${h}${URL_END}`, "gi");
const uniq = (list: string[]) => [...new Set(list)];
const all = (html: string, re: RegExp, group = 1) => uniq([...html.matchAll(re)].map((m) => m[group]));

export const PRINTS: Print[] = [
  {
    engine: "bokun",
    name: "Bokun",
    rank: 1,
    re: new RegExp(`(?:https?:)?//[a-z0-9.-]*bokun\\.io/${URL_END}|bokun(?:ChannelId|ChannelUUID|WidgetsLoader)[^"'<>]{0,80}|class="bokun[A-Za-z]+"[^>]{0,200}`, "gi"),
    ids: (html) => {
      const channel = all(html, /(?:bookingChannelUUID=|online-sales\/)([0-9a-f]{8}-[0-9a-f-]{27})/gi);
      const activity = all(html, /bokun\.io\/online-sales\/[0-9a-f-]{36}\/(?:experience|experience-calendar)\/(\d+)/gi);
      const lists = all(html, /bokun\.io\/online-sales\/[0-9a-f-]{36}\/product-list\/(\d+)/gi);
      if (!channel.length && !activity.length && !lists.length) return undefined;
      return {
        ...(channel.length ? { channelUuid: channel.length === 1 ? channel[0] : channel } : {}),
        ...(activity.length ? { activityIds: activity } : {}),
        ...(lists.length ? { productListIds: lists } : {}),
      };
    },
  },
  {
    engine: "johku",
    name: "Johku",
    rank: 1,
    re: host("johku\\.(?:com|fi)"),
    ids: (html) => {
      const hosts = all(html, /https?:\/\/([a-z0-9-]+\.johku\.(?:com|fi))/gi).filter((h) => !/^(static|cdn|assets|www|api|analytics|widget|maps)\./i.test(h));
      const shops = all(html, /https?:\/\/(?:www\.)?johku\.(?:com|fi)\/([a-z0-9_-]+)/gi).filter((s) => !/^(static|assets|js|css|img|api|fi|en|widget|widgets)$/i.test(s));
      const shop = hosts.length ? `https://${hosts[0]}` : shops.length ? `https://johku.com/${shops[0]}` : undefined;
      const shopId = all(html, /\bshop-id="([a-z0-9_-]+)"/gi);
      if (!shop && !shopId.length) return undefined;
      return { ...(shop ? { shop } : {}), ...(shopId.length ? { shopId: shopId[0] } : {}) };
    },
  },
  {
    engine: "fareharbor",
    name: "FareHarbor",
    rank: 1,
    re: host("fareharbor\\.com"),
    ids: (html) => {
      const short = all(html, /fareharbor\.com\/(?:embeds\/(?:book|calendar)\/|embeds\/script\/(?:items|calendar|book|tickets)\/|api\/v1\/companies\/)([a-z0-9_-]+)\//gi).filter((s) => !/^(embeds|static|api|images?|js|css|items|calendar|book)$/i.test(s));
      const items = all(html, /fareharbor\.com\/[^\s"'<>]*items\/(\d+)/gi);
      if (!short.length) return undefined;
      return { shortname: short[0], ...(items.length ? { itemIds: items } : {}) };
    },
  },
  { engine: "rezdy", name: "Rezdy", rank: 1, re: host("rezdy\\.com"), ids: (h) => sub(h, "rezdy\\.com") },
  { engine: "trekksoft", name: "TrekkSoft", rank: 1, re: host("trekksoft\\.com"), ids: (h) => sub(h, "trekksoft\\.com") },
  { engine: "checkfront", name: "Checkfront", rank: 1, re: host("checkfront\\.com"), ids: (h) => sub(h, "checkfront\\.com") },
  { engine: "regiondo", name: "Regiondo", rank: 1, re: host("regiondo\\.(?:com|net|de|fi)") },
  { engine: "peek", name: "Peek", rank: 1, re: host("peek\\.com") },
  { engine: "xola", name: "Xola", rank: 1, re: host("xola\\.(?:com|app)") },
  { engine: "bookeo", name: "Bookeo", rank: 1, re: host("bookeo\\.com") },
  { engine: "bookingkit", name: "bookingkit", rank: 1, re: host("bookingkit\\.(?:net|de|com)") },
  { engine: "turitop", name: "TuriTop", rank: 1, re: host("turitop\\.com") },
  { engine: "ticketinghub", name: "TicketingHub", rank: 1, re: host("ticketinghub\\.com") },
  { engine: "tourcms", name: "TourCMS", rank: 1, re: host("tourcms\\.com") },
  { engine: "ventrata", name: "Ventrata", rank: 1, re: host("ventrata\\.com") },
  { engine: "rezgo", name: "Rezgo", rank: 1, re: host("rezgo\\.com") },
  { engine: "orioly", name: "Orioly", rank: 1, re: host("orioly\\.com") },
  { engine: "travelotopos", name: "Travelotopos", rank: 1, re: host("travelotopos\\.com") },
  { engine: "doerz", name: "Doerz", rank: 1, re: host("doerz\\.com") },
  { engine: "visitrovaniemi", name: "Visit Rovaniemi shop", rank: 3, re: new RegExp(`https?://(?:www\\.)?visitrovaniemi\\.fi/(?:shop|kauppa|product|activity|book)${URL_END}|https?://(?:shop|booking)\\.visitrovaniemi\\.fi${URL_END}`, "gi") },

  // Restaurants
  { engine: "tableonline", name: "TableOnline", rank: 1, re: host("tableonline\\.fi") },
  { engine: "dinnerbooking", name: "DinnerBooking", rank: 1, re: host("dinnerbooking\\.(?:com|eu|fi)") },
  { engine: "resdiary", name: "ResDiary", rank: 1, re: host("resdiary\\.com") },
  { engine: "thefork", name: "TheFork", rank: 1, re: host("thefork\\.(?:com|fi)") },
  { engine: "quandoo", name: "Quandoo", rank: 1, re: host("quandoo\\.(?:com|fi)") },
  { engine: "opentable", name: "OpenTable", rank: 1, re: host("opentable\\.(?:com|fi)") },
  { engine: "bookatable", name: "Bookatable", rank: 1, re: host("bookatable\\.(?:com|fi)") },
  { engine: "tablein", name: "Tablein", rank: 1, re: host("tablein\\.com") },
  { engine: "resmio", name: "resmio", rank: 1, re: host("resmio\\.com") },
  { engine: "superb", name: "Superb", rank: 1, re: host("superbexperience\\.com") },
  { engine: "raflaamo", name: "Raflaamo (S Group)", rank: 1, re: host("raflaamo\\.fi") },

  // Places to stay
  { engine: "mews", name: "Mews", rank: 1, re: host("mews\\.(?:com|li)") },
  { engine: "cloudbeds", name: "Cloudbeds", rank: 1, re: host("cloudbeds\\.com") },
  { engine: "sirvoy", name: "Sirvoy", rank: 1, re: host("sirvoy\\.(?:com|me)") },
  { engine: "beds24", name: "Beds24", rank: 1, re: host("beds24\\.com") },
  { engine: "lodgify", name: "Lodgify", rank: 1, re: host("lodgify\\.com") },
  { engine: "smoobu", name: "Smoobu", rank: 1, re: host("smoobu\\.com") },
  { engine: "bookvisit", name: "BookVisit", rank: 1, re: host("(?:bookvisit|visitgroup|citybreak)\\.com") },
  { engine: "moder", name: "Moder (ModerBooking)", rank: 1, re: host("moder\\.fi") },
  { engine: "hotellinx", name: "Hotellinx", rank: 1, re: host("hotellinx\\.(?:com|fi)") },
  { engine: "nettihotelli", name: "Nettihotelli", rank: 1, re: host("nettihotelli\\.fi") },
  { engine: "simplebooking", name: "SimpleBooking", rank: 1, re: host("simplebooking\\.it") },
  { engine: "synxis", name: "SynXis", rank: 1, re: host("synxis\\.com") },
  { engine: "d-edge", name: "D-EDGE", rank: 1, re: host("secure-hotel-booking\\.com") },
  { engine: "profitroom", name: "Profitroom", rank: 1, re: host("(?:profitroom|upperbooking)\\.com") },
  { engine: "hotelrunner", name: "HotelRunner", rank: 1, re: host("hotelrunner\\.com") },
  { engine: "amenitiz", name: "Amenitiz", rank: 1, re: host("amenitiz\\.(?:io|com)") },
  { engine: "guestline", name: "Guestline", rank: 1, re: host("guestline\\.(?:net|com)") },
  { engine: "omnibees", name: "Omnibees", rank: 1, re: host("omnibees\\.com") },
  { engine: "clock", name: "Clock PMS", rank: 1, re: host("clock-software\\.com") },
  { engine: "roomcloud", name: "RoomCloud", rank: 1, re: host("roomcloud\\.net") },
  { engine: "bookingsync", name: "BookingSync", rank: 1, re: host("bookingsync\\.com") },
  { engine: "avvio", name: "Avvio", rank: 1, re: host("avvio\\.com") },
  { engine: "travelclick", name: "TravelClick", rank: 1, re: host("travelclick\\.com") },
  { engine: "booking-com", name: "Booking.com", rank: 3, re: new RegExp(`https?://(?:www\\.)?booking\\.com/(?:hotel|Share|share)${URL_END}`, "gi") },
  { engine: "airbnb", name: "Airbnb", rank: 3, re: new RegExp(`https?://(?:www\\.)?airbnb\\.[a-z.]+/(?:rooms|h|users)/${URL_END}`, "gi") },
  { engine: "lomarengas", name: "Lomarengas", rank: 3, re: host("lomarengas\\.fi") },

  // Appointments, slots, tickets
  { engine: "timma", name: "Timma", rank: 1, re: host("timma\\.fi") },
  { engine: "varaaheti", name: "Varaaheti", rank: 1, re: host("varaaheti\\.fi") },
  { engine: "vello", name: "Vello", rank: 1, re: host("vello\\.fi") },
  { engine: "slotti", name: "Slotti", rank: 1, re: host("slotti\\.fi") },
  { engine: "ajas", name: "Ajas", rank: 1, re: host("ajas\\.fi") },
  { engine: "enkora", name: "Enkora", rank: 1, re: host("enkora\\.fi") },
  { engine: "simplybook", name: "SimplyBook.me", rank: 1, re: host("simplybook\\.(?:me|it)") },
  { engine: "calendly", name: "Calendly", rank: 1, re: host("calendly\\.com") },
  { engine: "planyo", name: "Planyo", rank: 1, re: host("planyo\\.com") },
  { engine: "supersaas", name: "SuperSaaS", rank: 1, re: host("supersaas\\.(?:com|fi)") },
  { engine: "acuity", name: "Acuity Scheduling", rank: 1, re: host("(?:acuityscheduling|as\\.me)\\.com") },
  { engine: "booksy", name: "Booksy", rank: 1, re: host("booksy\\.com") },
  { engine: "eventbrite", name: "Eventbrite", rank: 1, re: host("eventbrite\\.[a-z.]+") },
  { engine: "lippu", name: "Lippu.fi", rank: 1, re: host("lippu\\.fi") },
  { engine: "liveto", name: "Liveto", rank: 1, re: host("liveto\\.(?:io|fi)") },
  { engine: "holvi", name: "Holvi shop", rank: 2, re: new RegExp(`https?://holvi\\.com/shop/${URL_END}`, "gi") },
  { engine: "wix-bookings", name: "Wix Bookings", rank: 1, re: /wix-bookings|bookings\.wixapps\.net|"bookingsServiceList"|\/book-online(?=["'/?])/gi },
  { engine: "taxibooker", name: "online taxi booking", rank: 1, re: host("(?:taxibooker|taxicaller|icabbi|limoanywhere)\\.[a-z]+") },

  // The operator's own shop
  { engine: "woocommerce-bookings", name: "own web shop (WooCommerce Bookings)", rank: 2, re: /wp-content\/plugins\/(?:woocommerce-bookings|yith-woocommerce-booking[a-z-]*|woocommerce-accommodation-bookings|booking-activities)[^\s"'<>]*/gi },
  { engine: "wp-travel-engine", name: "own web shop (WP Travel Engine)", rank: 2, re: /wp-content\/plugins\/(?:wp-travel-engine|wp-travel|tourmaster|tour-booking-manager)[^\s"'<>]*/gi },
  { engine: "wp-booking-plugin", name: "own booking calendar (WordPress plugin)", rank: 2, re: /wp-content\/plugins\/(?:bookly[a-z-]*|ameliabooking|vikbooking|motopress-hotel-booking[a-z-]*|wp-hotel-booking|booking|wp-booking-system[a-z-]*|booked|latepoint|wp-simple-booking-calendar[a-z-]*|hbook|fluent-booking)\/[^\s"'<>]*/gi },
  { engine: "woocommerce", name: "own web shop (WooCommerce)", rank: 2, re: /wp-content\/plugins\/woocommerce\/[^\s"'<>]*|add_to_cart_button|wc-ajax=add_to_cart|class="[^"]*woocommerce-(?:cart|page|js)[^"]*"/gi },
  { engine: "shopify", name: "own web shop (Shopify)", rank: 2, re: /cdn\.shopify\.com\/[^\s"'<>]*|Shopify\.shop\s*=\s*"[^"]+"/gi },
  { engine: "mycashflow", name: "own web shop (MyCashflow)", rank: 2, re: host("mycashflow\\.(?:fi|com)") },

  // Marketplaces
  { engine: "getyourguide", name: "GetYourGuide", rank: 3, re: host("getyourguide\\.[a-z.]+") },
  { engine: "viator", name: "Viator", rank: 3, re: host("viator\\.com") },
  { engine: "tripadvisor", name: "Tripadvisor", rank: 3, re: new RegExp(`https?://(?:www\\.)?tripadvisor\\.[a-z.]+/(?:AttractionProductReview|Commerce)${URL_END}`, "gi") },
  { engine: "klook", name: "Klook", rank: 3, re: host("klook\\.com") },
  { engine: "manawa", name: "Manawa", rank: 3, re: host("manawa\\.com") },
];

function sub(html: string, domain: string) {
  const names = all(html, new RegExp(`https?://([a-z0-9-]+)\\.${domain}`, "gi")).filter((n) => !/^(www|static|cdn|assets|app|api|support|widgets?)$/i.test(n));
  return names.length ? { account: names[0] } : undefined;
}

export const FORM_RE = /class="[^"]*(?:wpcf7-form|gform_wrapper|wpforms-form|elementor-form|forminator-custom-form|hs-form|nf-form|fluentform|ff-el-form|w-form|form-contact)[^"]*"|<form[^>]{0,300}(?:contact|enquir|inquir|booking|varaus|yhteydenotto|tarjouspyynt|request)[^>]{0,200}>|data-(?:form-id|formid|hook="form)[^>]{0,100}/gi;
export const MAILTO_RE = /mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;
export const TEL_RE = /href=["']tel:([+0-9 ()-]{6,24})/gi;
