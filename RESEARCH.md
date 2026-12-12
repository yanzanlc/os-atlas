# OS-Folio catalog research and adaptation

Research snapshot: 2026-12-11. The catalogue was reviewed in a local preview before publication. The original `dist/data.json` was not edited.

## Source and permission

The broad catalog is adapted from **Eylenburg and contributors, Operating Systems: Timeline and Family Tree**:

- Project: https://eylenburg.github.io/os_familytree.htm
- Current repository: https://github.com/eylenburg/eylenburg.github.io/tree/main/os-family-tree
- Old repository: https://github.com/eylenburg/os-family-tree — archived and directs readers to the current repository.
- Fixed commit: `091d3ad92215b0e8d50e4d5cddd131afdf006409`
- CSV: https://github.com/eylenburg/eylenburg.github.io/blob/091d3ad92215b0e8d50e4d5cddd131afdf006409/os-family-tree/Eylenburg_Operating_System_Timeline_Family_Tree.csv
- CSV Git blob: `eaa44d6bdd6ac245777a0cb8046a7b42f90732b5`
- Downloaded CSV SHA-256: `df1398b0cb19cda2704be022f62c21328e9eecce440f16faa86e5e15c30d73b7`
- Format documentation: https://github.com/eylenburg/eylenburg.github.io/blob/091d3ad92215b0e8d50e4d5cddd131afdf006409/os-family-tree/README.md
- Repository license: https://github.com/eylenburg/eylenburg.github.io/blob/091d3ad92215b0e8d50e4d5cddd131afdf006409/LICENSE

The source is **Creative Commons Attribution-ShareAlike 4.0 International**. It permits sharing and adaptation, including commercial use, with attribution, a license link, indication of changes, and ShareAlike. The catalog adaptation and its original explanatory text are distributed under CC BY-SA 4.0. This does not relicense the operating systems, third-party websites, names, logos, or unrelated application code. No upstream endorsement is implied.

The public-facing attribution and complete supplied license text are in `dist/catalog-attribution.txt`. The source snapshots are preserved under `research/`. The license terms are available at https://creativecommons.org/licenses/by-sa/4.0/ and https://creativecommons.org/licenses/by-sa/4.0/legalcode.en.

## Coverage and counts

The source webpage says “about 1,400”; the pinned CSV actually contains **1,512 active N rows**. All are accounted for:

- 139 rows map to 138 existing curated IDs; BSD Net/2 has two upstream rows.
- 1,373 rows become new catalog nodes.
- Two source-checked nodes, MIT Lisp Machine OS and early L4, make important stages explicit rather than leaving them buried inside combined source bars.
- Final catalog: **1,375 new systems, 6 new events, 138 enrichment records**.
- Combined with the unchanged original dataset: **1,627 systems and 30 events**, spanning **1951–2026**.
- Seventeen commented-out `#N` rows remain excluded and recorded in metadata; they are not active source nodes.

This is broad coverage, not a claim to enumerate every operating system. The upstream author explicitly notes that complete coverage of obscure hobby and embedded projects is impractical, and includes only selected Linux/BSD/Solaris distributions. The original curated distribution coverage is preserved.

## Import and identity policy

`research/build-catalog.py` parses the source using the documented CSV structure. Stable new IDs combine a normalized name with a hash of source identity fields. Every imported node retains the source name, parent label, dates, grouping, color, CSV line, and fixed commit. `research/import-map.json` records the full row-to-ID mapping.

Existing names and reviewed source spellings are matched to the original 252 IDs. Explicit disambiguation keeps Cisco IOS separate from Apple iOS, MIPS RISC/OS separate from Acorn RISC OS, the 2025 hobby System7 separate from Apple's System 7, Mac OS X Server 10 separate from Server 1.0, and Windows Server 2000 separate from Server 2003. OpenBeOS maps to Haiku, PostmarketOS to the existing postmarketOS/Nura record, and Mageia Linux to Mageia.

Names such as GMOS and J Operating System/LoseThos are retained as earlier historical stages, not asserted to be independent modern projects. Their later canonical names are not repeated as ordinary aliases. Counts describe displayed historical records, including versions/stages, not unique currently maintained products.

The source's N-row label changes can contain **renames, versions, successors, or several product lines**. For example, an IBSYS bar continues through IBM products, and the System III bar continues through UnixWare. Consequently:

- The full label history is stored as `upstreamNameHistory`, never automatically represented as a verified brand rename.
- Ordinary aliases are limited to matched source names and explicitly reviewed labels.
- 247 unverified or cross-canonical labels were removed from ordinary `aliases`, with reasons retained in metadata. They remain available in source history.
- Original curated parents and start years are never overwritten by enrichment.

## Dates and relationship limits

The source README explains that some dates are estimated from website availability. Empty endpoints and the special 2100 drawing workaround only produce `upstreamActive`; they do **not** assert current maintenance. Dates retain year/month/day precision where supplied.

All endpoints taken solely from the CSV are stored as **`upstreamEndYear` / `upstreamEndedAt`**. They do not drive a verified lifespan or discontinuation indicator. Generic descriptions explicitly identify them as the source's recorded timeline. The only added `endYear` values have individual evidence: ITS's MIT site shutdown in 1990, CTSS's MIT service shutdown on 1973-07-20, and the TrueOS project's 2020 discontinuation. Their `endMeaning` distinguishes the actual event; preservation may continue.

For blank-name rows that acquire a name later, the first named stage supplies the displayed start. The original unnamed span remains in provenance. A malformed PS Vita start `2011.17` is corrected to `2011-12-17` using Sony's announcement.

Primary parents follow the upstream project's stated code-derivation definition and are expressly attributed as source records. Direct children of the Linux kernel use the `kernel` relation (except Linux-libre). The 30 C connectors mix mergers, technical influence, and product succession—including MINIX to Linux—so they are archived, **not** converted automatically to code-ancestry edges. Missing or chronologically inconsistent source relations are omitted and recorded (Plexus/UTS versus retained System III dates, JTRON/microITRON versus retained ITRON dates). No claim is made that all 1,512 historical rows were independently re-researched.

L4/Inferno relationships received specific review: early L4 is a distinct node. L4/Alpha, L4/MIPS, Fiasco, Pistachio and P4 are independent implementations and connect to L4 by `influence`, not source inheritance. Fiasco→Fiasco.OC and Pistachio→NICTA L4-embedded→early OKL4 have documented implementation continuation and retain `lineage`; the note excludes the later rewritten OKL4 Microvisor. The EUMEL/L3 source bar is visibly labeled as a composite record. E1 and Gnuppix edges to that mixed bar are omitted because it cannot identify their concrete code parent. L4's earlier EUMEL/L3 context and Inferno's Plan 9 design context use `influence`.

## Source-checked representative additions

`research/enrich-catalog.py` adds bilingual original summaries and descriptions for ITS, MIT Lisp Machine OS, Genera, MCP, Exec 8, RSTS-11, RSX-11M, early L4, Inferno, and Singularity. Qubes receives an additional reviewed date and description. Unknown vendor, region, license, logo, and website fields remain empty; no guessed official URLs or missing-data product messages are inserted.

Representative primary/preservation sources:

- ITS preserved source and project history: https://github.com/PDP-10/its
- MIT Lisp Machine manual: https://www.softwarepreservation.org/projects/LISP/MIT/Weinreb_Moon-Lisp_Machine_Manual_Jan_1979.pdf
- Symbolics technical history: https://www.symbolics.biz/history.html
- Genera vendor overview and release chronology: https://www.symbolics.biz/genera.html
- Unisys MCP: https://www.unisys.com/product-info-sheet/ecs/clearpath-master-control-program-mcp/
- Unisys OS 2200 product catalog, section 9.3: https://www.unisys.com/siteassets/collateral/software-release-announcement/ss-78505252022-cpos220019-softwareprodcatalog.pdf
- DEC historical timeline preserved by CHM: https://archive.computerhistory.org/resources/text/DEC/dec.digital_%28DEC%29_timeline_1957-1997.102630354/timelinetext.htm
- DEC PDP-11 Software Handbook (1978): https://www.bitsavers.org/pdf/dec/pdp11/handbooks/PDP-11_Software_Handbook_1978.pdf
- L4 family: https://os.inf.tu-dresden.de/L4/
- seL4 official history: https://sel4.systems/About/history.html
- L4 research retrospective: https://www.cs.virginia.edu/~evans/cs4414/static/classes/class22/20years.pdf
- Inferno vendor: https://www.vitanuova.com/inferno/
- Singularity project archive: https://www.microsoft.com/en-us/research/project/singularity/
- Singularity public availability, 2008-03-04: https://news.microsoft.com/speeches/rick-rashid-techfest-2008-keynote/
- Qubes 1.0 release, 2012-09-03: https://blog.invisiblethings.org/2012/09/03/introducing-qubes-10.html
- Sony PS Vita launch date: https://sonyinteractive.com/en/press-releases/2011/playstationvita-available-in-japan-on-december-17-2011/
- CTSS shutdown participant account: https://www.multicians.org/thvv/7094.html
- TrueOS discontinuation: https://www.truenas.com/trueos-discontinuation/

Start-year corrections are explicit in `metadata.editorialCorrections`: Exec 8 to 1966 (Unisys), RSX-11M to its 1974 introduction (DEC), RSX-11M-PLUS to 1979 (DEC), Singularity to its 2008 public research kit, PS Vita to the corrected 2011 launch date, and Qubes to its first stable release in 2012. Research projects can predate these displayed release milestones; descriptions state that distinction.

Six new events cover Exec 8 (1966), RSX-11M (1974), CADR-era Lisp Machine (1978), Genera 7 Dynamic Windows (1986), L4 IPC research (1993), and the Singularity research release (2008). They use original bilingual summaries, with source links rather than copied article text.

## Reproduction and validation

Run from the repository root:

```sh
python research/build-catalog.py
python research/enrich-catalog.py
python research/check-catalog.py
```

The validation covers duplicate IDs, unresolved/self parent edges, graph cycles including influence edges, parent chronology, real calendar dates, event references, complete English visible fields, absence of CJK in `.en`, empty-website labeling, and separation of source endpoints from verified termination. The application should merge `enrichment` without changing curated `parents` or `year`.

Additional final review: the imported Android-based HarmonyOS row is merged into the existing HarmonyOS record without overriding its parents. HarmonyOS NEXT remains a separately labeled 2023 developer preview; HongMeng Kernel is explicitly a kernel and NEXT uses a kernel relation. DR-DOS/OpenDOS is identified as Udo Kuhnt’s 2002 Enhancement Project, not the original DR DOS product. Remaining independent records before 1965 are grouped under Early/Mainframe solely for navigation, not as an ancestry assertion.

## Optional Linux Distribution Panorama (`dist/linux-timeline.json`)

To keep the default global OS overview balanced while allowing deep exploration of the GNU/Linux distribution ecosystem, OS-Folio includes an on-demand dataset generated from **FabioLolix/LinuxTimeline** (`ldt.csv`):

- Repository: https://github.com/FabioLolix/LinuxTimeline
- Pinned commit: `d6c319ac9602fc0bbe8396ba97fdcce4403c8f0e`
- CSV Git blob: `ff5b7d6df972e152ca677969cb89751dc72909d1`
- License: GNU Free Documentation License, Version 1.3 or later (`GFDL-1.3-or-later`, archived in `research/linuxtimeline-LICENSE.txt`).
- Builder: `python3 research/build-linux-timeline.py` → outputs compact `dist/linux-timeline.json` (~84 KB), deduplicating 79 existing canonical nodes (e.g., Debian, Ubuntu, Red Hat, Slackware, Arch, Gentoo, SUSE, Fedora, Knoppix, postmarketOS) and adding **464** additional distributions with start/EOL dates, parent chains, rebased lineages, aliases, and archive references.
- Loaded lazily when the user enables **Linux 全景 +464** (`Linux Panorama +464`) in the map toolbar, via a Linux system's detail drawer, or via `?linux=full`.
