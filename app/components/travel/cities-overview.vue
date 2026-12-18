<script setup lang="ts">
import type { CityLocation, CityVisitSummary, CountryCityCount } from '~/types/travel';
import { formatDayShortWithYear } from '~/composables/travel';
import { usei18n } from '~/store/i18n.store';
import { loadRegionNames } from '~/utils/province-geo';

const props = defineProps<{
  summaries: CityVisitSummary[];
  countries: CountryCityCount[];
  activeCountry: string | null;
  highlightedCity?: CityLocation | null;
}>();

const emit = defineEmits<{
  'city-click': [iso3: string, cityId: string];
  'country-pick': [iso3: string | null];
  'city-hover': [loc: CityLocation | null];
}>();

type SortKey = 'city' | 'region' | 'days' | 'places' | 'lastVisit';
type SortDirection = 'asc' | 'desc';

interface CityRow {
  key: string;
  location: CityLocation;
  summary: CityVisitSummary;
  regionName: string;
  lastVisitLabel: string;
  daysBarWidth: string;
}

interface CountryGroup {
  iso3: string;
  name: string;
  countLabel: string;
  hasCoverPhotos: boolean;
  rows: CityRow[];
}

const FIRST_SORT_DIRECTION: Record<SortKey, SortDirection> = {
  city: 'asc',
  region: 'asc',
  days: 'desc',
  places: 'desc',
  lastVisit: 'desc',
};
const DAYS_BAR_MAX_PX = 120;
const DAYS_BAR_MIN_PX = 4;

const i18n = usei18n();
const { currentLanguage } = storeToRefs(i18n);
const { t } = i18n;

const nTrips = (n: number) => t('{{n}} trips', { n, count: n });

const sortKey = ref<SortKey>('days');
const sortDirection = ref<SortDirection>('desc');
const filterQuery = ref('');

const columns = computed<{ key: SortKey; label: string; numeric: boolean }[]>(() => [
  { key: 'city', label: t('City'), numeric: false },
  { key: 'region', label: t('Region'), numeric: false },
  { key: 'days', label: t('Days'), numeric: false },
  { key: 'places', label: t('Places'), numeric: true },
  { key: 'lastVisit', label: t('Last visit'), numeric: true },
]);

const sortOn = (key: SortKey) => {
  if (sortKey.value === key) {
    sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortDirection.value = FIRST_SORT_DIRECTION[key];
  }
};

const ariaSort = (key: SortKey) => {
  if (sortKey.value !== key) return 'none';
  return sortDirection.value === 'asc' ? 'ascending' : 'descending';
};

const sortArrow = (key: SortKey) => {
  if (sortKey.value !== key) return '';
  return sortDirection.value === 'asc' ? '↑' : '↓';
};

const regionNameMap = ref<Map<string, string>>(new Map());

watchEffect(async () => {
  const iso3Set = new Set(props.summaries.map((s) => s.country.iso3));
  const records = await Promise.all([...iso3Set].map(loadRegionNames));
  const merged = new Map<string, string>();
  for (const record of records) {
    for (const [code, name] of Object.entries(record)) merged.set(code, name);
  }
  regionNameMap.value = merged;
});

const cityKey = (loc: CityLocation) => `${loc.country}/${loc.city}`;

const compareRows: Record<SortKey, (a: CityRow, b: CityRow) => number> = {
  city: (a, b) => a.summary.city.name.localeCompare(b.summary.city.name, currentLanguage.value),
  region: (a, b) => a.regionName.localeCompare(b.regionName, currentLanguage.value),
  days: (a, b) => a.summary.visitCount - b.summary.visitCount,
  places: (a, b) => a.summary.placeCount - b.summary.placeCount,
  lastVisit: (a, b) => a.summary.lastVisited.localeCompare(b.summary.lastVisited),
};

const sortRows = (rows: CityRow[]): CityRow[] => {
  const sign = sortDirection.value === 'asc' ? 1 : -1;
  const compare = compareRows[sortKey.value];
  return [...rows].sort((a, b) => sign * compare(a, b) || compareRows.city(a, b));
};

const matchesQuery = (row: CityRow, query: string): boolean =>
  !query ||
  row.summary.city.name.toLowerCase().includes(query) ||
  row.regionName.toLowerCase().includes(query);

const maxDays = computed(() => Math.max(1, ...props.summaries.map((s) => s.visitCount)));

const allRows = computed<CityRow[]>(() =>
  props.summaries.map((summary) => {
    const location = { country: summary.country.iso3, city: summary.city.id };
    const barPx = Math.round((summary.visitCount / maxDays.value) * DAYS_BAR_MAX_PX);
    return {
      key: cityKey(location),
      location,
      summary,
      regionName: regionNameMap.value.get(summary.city.region) ?? '',
      lastVisitLabel: formatDayShortWithYear(summary.lastVisited, currentLanguage.value),
      daysBarWidth: `${Math.max(DAYS_BAR_MIN_PX, barPx)}px`,
    };
  }),
);

const countryGroups = computed<CountryGroup[]>(() => {
  const query = filterQuery.value.trim().toLowerCase();
  return props.countries
    .map((country) => {
      const countryRows = allRows.value.filter((row) => row.location.country === country.iso3);
      const rows = sortRows(countryRows.filter((row) => matchesQuery(row, query)));
      const countLabel = rows.length === countryRows.length
        ? t('{{n}} cities', { n: rows.length, count: rows.length })
        : t('{{n}} of {{m}} cities', { n: rows.length, m: countryRows.length });
      return {
        iso3: country.iso3,
        name: country.name,
        countLabel,
        hasCoverPhotos: rows.some((row) => row.summary.coverPhotoUrl),
        rows,
      };
    })
    .filter((group) => group.rows.length);
});

const totalCityCount = computed(() => props.countries.reduce((sum, c) => sum + c.cityCount, 0));

const highlightedKey = computed(() => (props.highlightedCity ? cityKey(props.highlightedCity) : null));
</script>

<template>
  <section class="cities-overview" aria-labelledby="cities-overview-title">
    <div class="cities-overview__head">
      <h2 id="cities-overview-title" class="cities-overview__title">{{ $t('Visited cities') }}</h2>
      <label class="cities-overview__search">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          v-model="filterQuery"
          type="search"
          class="cities-overview__search-input"
          :placeholder="$t('Filter cities')"
          :aria-label="$t('Filter cities')"
        >
      </label>
    </div>

    <div class="cities-overview__countries" role="group" :aria-label="$t('Filter by country')">
      <button
        type="button"
        class="cities-overview__country"
        :aria-pressed="activeCountry === null"
        @click="emit('country-pick', null)"
      >
        {{ $t('All') }}<span class="cities-overview__country-count">{{ totalCityCount }}</span>
      </button>
      <button
        v-for="country in countries"
        :key="country.iso3"
        type="button"
        class="cities-overview__country"
        :aria-pressed="activeCountry === country.iso3"
        @click="emit('country-pick', country.iso3)"
      >
        {{ country.name }}<span class="cities-overview__country-count">{{ country.cityCount }}</span>
      </button>
    </div>

    <p
      v-if="!countryGroups.length"
      class="cities-overview__empty"
      v-text="t('No cities match “{{q}}”.', { q: filterQuery })"
    />

    <div v-for="group in countryGroups" :key="group.iso3" class="cities-overview__group">
      <h3 class="cities-overview__country-heading">
        <span>{{ group.name }}</span>
        <span class="cities-overview__country-summary">{{ group.countLabel }}</span>
      </h3>

      <div class="cities-overview__scroll">
        <table class="city-table">
          <thead>
            <tr>
              <th
                v-for="column in columns"
                :key="column.key"
                scope="col"
                class="city-table__head"
                :class="[`city-table__col--${column.key}`, { 'city-table__cell--numeric': column.numeric }]"
                :aria-sort="ariaSort(column.key)"
              >
                <button
                  type="button"
                  class="city-table__sort"
                  :class="{ 'city-table__sort--active': sortKey === column.key }"
                  @click="sortOn(column.key)"
                >
                  {{ column.label }}<span aria-hidden="true">{{ sortArrow(column.key) }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in group.rows"
              :key="row.key"
              class="city-table__row"
              :class="{ 'city-table__row--highlighted': row.key === highlightedKey }"
              @mouseenter="emit('city-hover', row.location)"
              @mouseleave="emit('city-hover', null)"
            >
              <th scope="row" class="city-table__city">
                <span class="city-table__city-inner">
                  <span v-if="group.hasCoverPhotos" class="city-table__thumb">
                    <img
                      v-if="row.summary.coverPhotoUrl"
                      :src="row.summary.coverPhotoUrl"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    >
                  </span>
                  <button
                    type="button"
                    class="city-table__city-name"
                    @click="emit('city-click', row.location.country, row.location.city)"
                    @focus="emit('city-hover', row.location)"
                    @blur="emit('city-hover', null)"
                  >
                    {{ row.summary.city.name }}
                  </button>
                  <span v-if="row.summary.tripCount > 1" class="city-table__trips">
                    {{ nTrips(row.summary.tripCount) }}
                  </span>
                </span>
              </th>
              <td class="city-table__region">{{ row.regionName }}</td>
              <td>
                <span class="city-table__days">
                  <span class="city-table__days-bar" :style="{ width: row.daysBarWidth }" />
                  <span class="city-table__number">{{ row.summary.visitCount }}</span>
                </span>
              </td>
              <td class="city-table__cell--numeric city-table__number">{{ row.summary.placeCount }}</td>
              <td class="city-table__cell--numeric city-table__last-visit">{{ row.lastVisitLabel }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.cities-overview {
  margin-top: rem(8);
  display: flex;
  flex-direction: column;
  gap: rem(24);

  &__head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: rem(16);
  }

  &__title {
    font-size: rem(28);
    line-height: 1.1;
    letter-spacing: -0.02em;
    font-weight: 500;
    color: $text;
  }

  &__search {
    display: flex;
    align-items: center;
    gap: rem(10);
    height: rem(44);
    width: rem(280);
    max-width: 100%;
    padding: 0 rem(14);
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-radius: rem(8);
    color: $text-secondary;
    transition: $transition-fast;

    &:focus-within {
      border-color: $accent;
    }
  }

  &__search-input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: none;
    font: inherit;
    font-size: rem(14);
    color: $text;

    &::placeholder {
      color: $text-secondary;
    }
  }

  &__countries {
    display: flex;
    flex-wrap: wrap;
    gap: rem(8);
  }

  &__country {
    height: rem(44);
    padding: 0 rem(16);
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-radius: rem(8);
    background: none;
    font: inherit;
    font-size: rem(14);
    color: $text;
    cursor: pointer;
    transition: $transition-fast;

    &:hover {
      border-color: $accent;
    }

    &[aria-pressed='true'] {
      border-color: $accent;
      background: $translucent-accent;
      color: $accent-text;
    }
  }

  &__country-count {
    margin-left: rem(8);
    color: $text-secondary;
    font-variant-numeric: tabular-nums;
  }

  &__empty {
    color: $text-secondary;
    font-size: rem(14);
  }

  &__country-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: rem(12);
    padding-bottom: rem(10);
    border-bottom: 1px solid $border-color;
    font-size: rem(18);
    font-weight: 500;
    color: $text;
  }

  &__country-summary {
    font-size: rem(13);
    font-weight: 400;
    color: $text-secondary;
  }

  &__scroll {
    overflow-x: auto;
  }
}

.city-table {
  width: 100%;
  min-width: rem(600);
  border-collapse: separate;
  border-spacing: 0;

  th,
  td {
    padding: rem(10) rem(12);
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    font-size: rem(14);
    font-weight: 400;
    text-align: left;
    vertical-align: middle;
    color: $text;

    &.city-table__head {
      padding-top: 0;
      padding-bottom: 0;
    }

    &.city-table__cell--numeric {
      text-align: right;
    }

    &.city-table__region,
    &.city-table__last-visit {
      color: $text-secondary;
    }
  }

  tbody tr:last-child > * {
    border-bottom: none;
  }

  &__col--city { width: 32%; }
  &__col--region { width: 22%; }
  &__col--days { width: 24%; }
  &__col--places { width: 9%; }
  &__col--lastVisit { width: 13%; }

  &__sort {
    display: inline-flex;
    align-items: center;
    gap: rem(6);
    min-height: rem(44);
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    font-size: rem(13);
    color: $text-secondary;
    cursor: pointer;

    &--active,
    &:hover {
      color: $accent-text;
    }
  }

  &__row {
    transition: $transition-fast;

    &:hover > *,
    &--highlighted > * {
      background: rgba(var(--v-theme-on-surface), 0.05);
    }

    &:hover .city-table__city-name,
    &--highlighted .city-table__city-name {
      color: $accent-text;
    }
  }

  &__city-inner {
    display: flex;
    align-items: center;
    gap: rem(12);
    min-height: rem(36);
  }

  &__thumb {
    flex: none;
    width: rem(36);
    height: rem(36);
    border-radius: rem(6);
    overflow: hidden;
    background: rgb(var(--v-theme-surface-variant));

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  &__city-name {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    font-size: rem(15);
    font-weight: 500;
    color: $text;
    text-align: left;
    cursor: pointer;
    transition: $transition-fast;
  }

  &__trips {
    font-size: rem(12);
    color: $text-secondary;
    white-space: nowrap;
  }

  &__last-visit {
    white-space: nowrap;
  }

  &__days {
    display: flex;
    align-items: center;
    gap: rem(8);
  }

  &__days-bar {
    flex: none;
    height: rem(8);
    border-radius: 0 rem(4) rem(4) 0;
    background: $accent;
  }

  &__number {
    font-variant-numeric: tabular-nums;
  }
}
</style>
