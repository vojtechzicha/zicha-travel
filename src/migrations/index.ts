import * as migration_20261101_114140_baseline from './20261101_114140_baseline';
import * as migration_20261101_114141_production_alignment from './20261101_114141_production_alignment';
import * as migration_20261114_093448_claude_connector from './20261114_093448_claude_connector';
import * as migration_20261129_092811_accommodation_photos_coords from './20261129_092811_accommodation_photos_coords';
import * as migration_20261129_102838_accommodation_proposed_by from './20261129_102838_accommodation_proposed_by';
import * as migration_20261129_135810_pending_vote_proposal from './20261129_135810_pending_vote_proposal';

export const migrations = [
  {
    up: migration_20261101_114140_baseline.up,
    down: migration_20261101_114140_baseline.down,
    name: '20261101_114140_baseline',
  },
  {
    up: migration_20261101_114141_production_alignment.up,
    down: migration_20261101_114141_production_alignment.down,
    name: '20261101_114141_production_alignment',
  },
  {
    up: migration_20261114_093448_claude_connector.up,
    down: migration_20261114_093448_claude_connector.down,
    name: '20261114_093448_claude_connector',
  },
  {
    up: migration_20261129_092811_accommodation_photos_coords.up,
    down: migration_20261129_092811_accommodation_photos_coords.down,
    name: '20261129_092811_accommodation_photos_coords',
  },
  {
    up: migration_20261129_102838_accommodation_proposed_by.up,
    down: migration_20261129_102838_accommodation_proposed_by.down,
    name: '20261129_102838_accommodation_proposed_by',
  },
  {
    up: migration_20261129_135810_pending_vote_proposal.up,
    down: migration_20261129_135810_pending_vote_proposal.down,
    name: '20261129_135810_pending_vote_proposal'
  },
];
