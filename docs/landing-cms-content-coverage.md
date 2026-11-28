# Landing CMS v2 — Content Coverage Matrix

Audit scope: public renderer, CMS draft/publish payload, media library, course management and staff APIs. The prototype screenshots are interaction references only; they are not visual specifications.

| Section | Component/content | Previous source | v2 owner | Editor | Preview path | Policy |
|---|---|---|---|---|---|---|
| Header | Logo, brand text, guest CTA | Hard-coded Navbar | CMS | Media, text, link | header.mediaPath, header.primaryCta | Editable |
| Header | Navigation items, order, anchor | NAV_ITEMS | CMS | Repeater | header.items.{id} | Editable |
| Header | Auth state, account menu, permissions | Session/system | System | Protected note | n/a | System-managed |
| Hero | Eyebrow, split heading, description | Mixed hard-code/CMS v1 | CMS | Text/heading | hero.eyebrow/title/titleAccent/description | Editable |
| Hero | Highlights | Hard-coded JSX | CMS | Repeater | hero.items.{id} | Editable |
| Hero | CTA pair | CMS v1 labels only | CMS | Link editor | hero.primaryCta/secondaryCta | Editable |
| Hero | Hero media + alt | CMS v1 URL | CMS/media library | Media picker | hero.mediaPath | Editable |
| Statistics | Icon, value, prefix/suffix, label, description | METRICS | CMS | Repeater/icon fields | statistics.items.{id} | Editable |
| About | Header, image/alt | Mixed | CMS/media library | Text/media | about.* | Editable |
| About | Learning pillars | PILLARS with v1 override | CMS | Repeater | about.items.{id} | Editable |
| Benefits | Header, cards, card media/badge/copy | Mostly hard-coded JSX | CMS v2 | Repeater/media | benefits.items.{id} | Editable; renderer migration remains incremental |
| Courses | Section copy, CTA, order/featured | Mixed | CMS | Text/link/repeater | courses.* | Editable |
| Courses | Course identity | Course module | Business entity reference | Course selector | courses.items.{id}.entityId | Read-only source |
| Courses | Name/cover/badge/marketing description/highlights | Static COURSES | CMS marketing override | Media + nested repeater | courses.items.{id}.* | Editable override |
| Courses | Sessions, tuition, curriculum, status | Course module | Business source | Source label/reset | n/a | Protected/read-only |
| Roadmap | Header, stages, band range, copy, order | STAGES with v1 override | CMS | Repeater | roadmap.items.{id} | Editable; numbering computed |
| Teachers | Section copy, CTA, order | Mixed | CMS | Text/link/repeater | teachers.* | Editable |
| Teachers | Staff identity | Staff module | Business entity reference | Staff selector | teachers.items.{id}.entityId | Read-only source |
| Teachers | Public display name/title/score/avatar/profile/certificates | TEACHERS | CMS public override | Media/nested repeater | teachers.items.{id}.* | Editable override |
| Teachers | HR profile, role, employment status | Staff module | System/business | Protected note | n/a | Protected |
| Achievements | Student name, public score/badge/image/copy | BANG_VANG_ITEMS | CMS | Score/media/repeater | feedback.items.{id} | Editable; publication consent remains an operating responsibility |
| Feedback/philosophy | Gallery, captions, quotations, methods | INTENSIVE_LR_FEEDBACKS + JSX | CMS target | Repeater/media | feedback.items.{id} | Main achievement gallery wired; deeper philosophy blocks remain compatibility fallback |
| Consultation | Intro, benefits, hotline/form copy | Mixed | CMS | Text/repeater | consultation.* | Editable marketing copy |
| Consultation | Field keys, required flags, validation, submit workflow | Form/system | System | Protected note | n/a | Protected |
| Footer | Brand, social/contact/legal groups | Hard-coded Footer | CMS v2 | Media/repeater/link | footer.* | Schema/editor ready; renderer migration remains incremental |

## Stable schema and migration

- Schema version: 2.
- Existing v1 section IDs, custom labels, copy, images and repeater items are retained.
- String CTAs are migrated to objects containing label and href.
- Missing Header, Statistics and Footer sections are added without resetting saved sections.
- Draft and published snapshots continue to use the same page payload; normalization occurs at the application boundary.

## Source-of-truth rules

- CMS owns marketing copy, display order, visibility, media references and permitted overrides.
- Courses and staff remain authoritative for operational data.
- Authentication, permissions, consultation field keys, validation and lead workflow are not editable.
- Public page and iframe preview use the same component registry and schema normalizer.
