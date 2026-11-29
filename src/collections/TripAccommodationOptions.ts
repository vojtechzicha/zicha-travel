import { APIError, type CollectionConfig } from 'payload'
import { canManageChata, chataScopedAccess, refId } from '../lib/access'
import {
  deleteProposalEndpoint,
  proposeAccommodationEndpoint,
  updateProposalEndpoint,
} from '../utils/accommodationProposals'

// Candidate cottages of a chata in the planning phase ("Plánujeme" —
// docs/PRD-planovani.md). Public read; an option can be limited to some of
// the chata's date options (a place already booked for one weekend).
// Participants suggest places of their own from the page ("Navrhnout
// ubytování") through the endpoints below; collection access stays with
// the chata's admins.
export const TripAccommodationOptions: CollectionConfig = {
  slug: 'trip-accommodation-options',
  labels: {
    singular: { en: 'Accommodation option', cs: 'Chalupa k hlasování' },
    plural: { en: 'Accommodation options', cs: 'Chalupy k hlasování' },
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'chata', 'locationNote', 'proposedBy'],
    group: { en: 'Planning', cs: 'Plánování' },
    description: {
      en: 'Candidate places to stay, voted on while the chata is in the planning phase.',
      cs: 'Chalupy, o kterých se hlasuje, dokud je chata ve fázi plánování.',
    },
  },
  access: {
    read: () => true,
    create: chataScopedAccess,
    update: chataScopedAccess,
    delete: chataScopedAccess,
  },
  endpoints: [proposeAccommodationEndpoint, updateProposalEndpoint, deleteProposalEndpoint],
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req }) => {
        // The access Where scopes only STORED docs — the incoming chata
        // must be manageable too, or a scoped admin could create (or move)
        // an option into another chata
        const chataRef = data?.chata ?? originalDoc?.chata
        if (req.user && chataRef != null && !canManageChata(req.user, refId(chataRef))) {
          throw new APIError('Forbidden', 403)
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'chata',
      type: 'relationship',
      relationTo: 'chatas',
      required: true,
      index: true,
    },
    {
      name: 'name',
      type: 'text',
      required: true,
      admin: {
        description: {
          en: 'Name of the place (e.g. "Kamenná chalupa")',
          cs: 'Název chalupy (např. „Kamenná chalupa“)',
        },
      },
    },
    {
      name: 'locationNote',
      type: 'text',
      label: { en: 'Location', cs: 'Kde to je' },
      admin: {
        description: {
          en: 'Shown next to the name (e.g. "Bezdědice, pod Bezdězem")',
          cs: 'Zobrazí se vedle názvu (např. „Bezdědice, pod Bezdězem“)',
        },
      },
    },
    {
      name: 'url',
      type: 'text',
      label: { en: 'Listing link', cs: 'Odkaz na nabídku' },
      admin: {
        description: {
          en: 'Link to the listing (e-chalupy, Booking…) so people can browse the details',
          cs: 'Odkaz na nabídku (e-chalupy, Booking…), kde si lidé prohlédnou detaily',
        },
      },
    },
    {
      name: 'description',
      type: 'textarea',
      admin: {
        description: {
          en: 'One or two factual sentences (capacity, what stands out)',
          cs: 'Jedna dvě věcné věty (kapacita, co stojí za zmínku)',
        },
      },
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: {
          en: 'Photo shown on the card (optional)',
          cs: 'Fotka na kartě (nepovinná)',
        },
      },
    },
    {
      name: 'photos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      label: { en: 'More photos', cs: 'Další fotky' },
      admin: {
        description: {
          en: 'Gallery behind the card photo: a tap on the card opens all of them. The card photo above stays the cover.',
          cs: 'Galerie za fotkou na kartě: klepnutím na kartu se otevřou všechny. Fotka na kartě výše zůstává titulní.',
        },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'lat',
          type: 'number',
          label: { en: 'Latitude', cs: 'Zeměpisná šířka' },
          min: -90,
          max: 90,
          admin: {
            width: '50%',
            step: 0.000001,
            description: {
              en: 'Pin on the planning map, e.g. 54.1712',
              cs: 'Špendlík na mapě v plánování, např. 54.1712',
            },
          },
        },
        {
          name: 'lng',
          type: 'number',
          label: { en: 'Longitude', cs: 'Zeměpisná délka' },
          min: -180,
          max: 180,
          admin: {
            width: '50%',
            step: 0.000001,
            description: {
              en: 'e.g. 15.2845. Both are needed for the pin.',
              cs: 'např. 15.2845. Špendlík potřebuje obě hodnoty.',
            },
          },
        },
      ],
    },
    {
      name: 'proposedBy',
      type: 'relationship',
      relationTo: 'participants',
      // never populated: the option is public, the participant doc is not
      maxDepth: 0,
      label: { en: 'Suggested by', cs: 'Navrhl(a)' },
      admin: {
        position: 'sidebar',
        description: {
          en: 'The participant who suggested this place on the planning page. They can edit or delete it there. Empty = entered in the admin.',
          cs: 'Účastník, který chalupu navrhl na plánovací stránce. Může ji tam upravit nebo smazat. Prázdné = zadáno v administraci.',
        },
      },
      filterOptions: ({ data }) => {
        if (data?.chata) return { chata: { equals: data.chata } }
        return false
      },
    },
    {
      name: 'dateOptions',
      type: 'relationship',
      relationTo: 'trip-date-options',
      hasMany: true,
      label: { en: 'Available dates', cs: 'Volné termíny' },
      admin: {
        description: {
          en: 'Date options this place is available for. Empty = available for all of them.',
          cs: 'Termíny, ve kterých je chalupa volná. Prázdné = volná ve všech.',
        },
      },
      filterOptions: ({ data }) => {
        if (data?.chata) {
          return {
            chata: {
              equals: data.chata,
            },
          }
        }
        return false
      },
    },
  ],
}
