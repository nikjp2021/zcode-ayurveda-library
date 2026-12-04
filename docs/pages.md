# What the site builds, and why

13 pages. Everything else is data, not pages.

| Page | What it is |
|---|---|
| `/` | Home — hero, Monthly Highlights, Editorial Picks, the four pillars |
| `/search/` | Keyword + semantic search over every record |
| `/explore-ayurveda/` `/connect/` `/innovation/` `/promote/` | The four pillars |
| `/about/` `/governance/` `/team/` `/contact/` | Who runs this and how |
| `/privacy-policy/` `/terms-of-use/` | Policy |
| `/admin/` | Editorial console |

## Why there is no page per Zotero record

The collection is ~11,400 records and growing. A prerendered page per record
means thousands of pages, a build measured in minutes, and a deploy that stores
every record twice — once as a page, once in the search index.

It was also wrong for the reader. Search results and the home carousel already
link to the DOI or the publisher, which is the authoritative version of the
record and carries the full abstract. The prerendered mirror was a thing to keep
in sync with no reader arriving through it: nothing on the site ever linked to
`/items/*`.

Discovery is the product here — curated collections, Monthly Highlights, and
vector search that connects Sanskrit, practitioner and scientific vocabulary. A
page per record works against all three.

## If a detail view is ever needed

Render it client-side from the record index the search page already loads
(`/api/search-index`, backed by R2). One template, zero prerendered pages, and it
stays correct as the collection grows. Do not reintroduce `getStaticPaths`.