<script setup lang="ts">
import type { CityVisitSummary } from '~/types/travel';
import { formatDayShortWithYear } from '~/composables/travel';
import { usei18n } from '~/store/i18n.store';
import { loadRegionNames } from '~/utils/province-geo';

const props = defineProps<{
  summaries: CityVisitSummary[];
}>();

const emit = defineEmits<{
  'city-click': [iso3: string, cityId: string];
}>();

const i18n = usei18n();
const { currentLanguage } = storeToRefs(i18n);
const { t } = i18n;

const nDays = (n: number) => t('{{n}} days', { n, count: n });
const nTrips = (n: number) => t('{{n}} trips', { n, count: n });
const nPlaces = (n: number) => t('{{n}} places', { n, count: n });

const visitStats = (summary: CityVisitSummary): string =>
  [
    nDays(summary.visitCount),
    nPlaces(summary.placeCount),
    summary.tripCount > 1 ? nTrips(summary.tripCount) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

const filterQuery = ref('');
type SortMode = 'recent' | 'visits' | 'alpha';
const sortBy = ref<SortMode>('recent');
const sortOptions = computed(() => [
  { value: 'recent' as const, title: t('Most recent') },
  { value: 'visits' as const, title: t('Most days') },
  { value: 'alpha' as const, title: t('A–Z') },
]);

const filteredSortedSummaries = computed<CityVisitSummary[]>(() => {
  const q = filterQuery.value.trim().toLowerCase();
  const filtered = q
    ? props.summaries.filter(
        (s) => s.city.name.toLowerCase().includes(q) || s.country.name.toLowerCase().includes(q),
      )
    : props.summaries;

  const sorted = [...filtered];
  if (sortBy.value === 'recent') sorted.sort((a, b) => b.lastVisited.localeCompare(a.lastVisited));
  else if (sortBy.value === 'visits') sorted.sort((a, b) => b.visitCount - a.visitCount || a.city.name.localeCompare(b.city.name));
  else sorted.sort((a, b) => a.city.name.localeCompare(b.city.name, currentLanguage.value));
  return sorted;
});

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

interface RegionGroup {
  code: string;
  name: string;
  cities: CityVisitSummary[];
}

interface CountryGroup {
  iso3: string;
  name: string;
  regions: RegionGroup[];
  hasMultipleRegions: boolean;
}

const countryGroups = computed<CountryGroup[]>(() => {
  const countryMap = new Map<string, { iso3: string; name: string; regionMap: Map<string, CityVisitSummary[]> }>();

  for (const summary of filteredSortedSummaries.value) {
    const { iso3, name } = summary.country;
    if (!countryMap.has(iso3)) countryMap.set(iso3, { iso3, name, regionMap: new Map() });
    const country = countryMap.get(iso3)!;
    const regionCode = summary.city.region || '__none__';
    if (!country.regionMap.has(regionCode)) country.regionMap.set(regionCode, []);
    country.regionMap.get(regionCode)!.push(summary);
  }

  return [...countryMap.values()].map(({ iso3, name, regionMap }) => {
    const regions: RegionGroup[] = [...regionMap.entries()].map(([code, cities]) => ({
      code,
      name: code === '__none__' ? '' : (regionNameMap.value.get(code) ?? code),
      cities,
    }));
    return { iso3, name, regions, hasMultipleRegions: regions.length > 1 };
  });
});
</script>

<template>
  <div class="cities-overview">
    <div class="cities-overview__head">
      <h2 class="cities-overview__title">{{ $t('Visited cities') }}</h2>
      <div class="cities-overview__filters">
        <v-text-field
          v-model="filterQuery"
          density="compact"
          variant="outlined"
          color="on-surface"
          prepend-inner-icon="fas fa-magnifying-glass"
          :placeholder="$t('Filter cities')"
          clearable
          hide-details
          class="cities-overview__search"
        />
        <v-select
          v-model="sortBy"
          density="compact"
          variant="outlined"
          :items="sortOptions"
          item-title="title"
          item-value="value"
          hide-details
          class="cities-overview__sort"
        />
      </div>
    </div>

    <p
      v-if="!countryGroups.length"
      class="cities-overview__empty"
      v-text="t('No cities match “{{q}}”.', { q: filterQuery })"
    />

    <div
      v-for="group in countryGroups"
      :key="group.iso3"
      class="cities-overview__group"
    >
      <h3 class="cities-overview__country">{{ group.name }}</h3>

      <div
        v-for="region in group.regions"
        :key="region.code"
        class="cities-overview__region"
      >
        <h4 v-if="group.hasMultipleRegions && region.name" class="cities-overview__region-name">
          {{ region.name }}
        </h4>
        <ul class="cities-overview__list">
          <li v-for="summary in region.cities" :key="`${summary.country.iso3}/${summary.city.id}`">
            <button
              type="button"
              class="cities-overview__item"
              @click="emit('city-click', summary.country.iso3, summary.city.id)"
            >
              <span class="cities-overview__city-name">{{ summary.city.name }}</span>
              <span class="cities-overview__last-visited">
                {{ formatDayShortWithYear(summary.lastVisited, currentLanguage) }}
              </span>
              <span class="cities-overview__stats">{{ visitStats(summary) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.cities-overview {
  margin-top: rem(8);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: rem(12);
    margin-bottom: rem(20);
  }

  &__title {
    font-size: rem(28);
    line-height: 1.1;
    letter-spacing: -0.02em;
    font-weight: 500;
    color: $text;
    margin: 0;
  }

  &__filters {
    display: flex;
    gap: rem(10);
  }

  &__search {
    flex: 1 1 rem(280);
    min-width: rem(200);
    max-width: rem(320);
    font-size: rem(16);
  }

  &__sort {
    width: rem(200);
  }

  &__empty {
    color: $text-secondary;
    font-size: rem(13);
    opacity: 0.6;
    padding: rem(24) 0;
  }

  &__group {
    & + & {
      margin-top: rem(36);
    }
  }

  &__country {
    font-size: rem(18);
    font-weight: 500;
    color: $text;
    padding-bottom: rem(8);
    border-bottom: 1px solid $border-color;
  }

  &__region-name {
    font-size: rem(13);
    font-weight: 500;
    color: $text-secondary;
    margin-top: rem(16);
  }

  &__list {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(rem(260), 1fr));
    column-gap: rem(32);
  }

  &__item {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: rem(2) rem(12);
    width: 100%;
    padding: rem(10) 0;
    background: none;
    border: none;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    color: inherit;
    text-align: left;
    cursor: pointer;

    &:hover .cities-overview__city-name {
      color: $accent-text;
    }
  }

  &__city-name {
    font-size: rem(15);
    font-weight: 500;
    color: $text;
    transition: $transition-fast;
  }

  &__last-visited {
    font-size: rem(12);
    color: $text-secondary;
    white-space: nowrap;
  }

  &__stats {
    grid-column: 1 / -1;
    font-size: rem(13);
    color: $text-secondary;
    font-variant-numeric: tabular-nums;
  }
}
</style>
