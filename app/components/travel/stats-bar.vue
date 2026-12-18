<script setup lang="ts">
import type { TravelTrip, TravelCountry, TravelView } from '~/types/travel';
import { daySpan, tripsForCountry } from '~/composables/travel';
import { usei18n } from '~/store/i18n.store';
import { useTravelStore } from '~/store/travel.store';
import { COUNTRY_SUBDIVISION_META } from '~/utils/travel-geo';

interface Props {
  view: TravelView;
  trips: TravelTrip[];
  country?: TravelCountry;
  trip?: TravelTrip;
  countryDayCount?: number;
  tripDayCount?: number;
  tripPhotoCount?: number;
  tripCityCount?: number;
  tripRegionCount?: number;
  multiCountry?: boolean;
}

interface StatItem {
  value: number;
  total?: number;
  label: string;
}

const props = defineProps<Props>();
const { countries } = storeToRefs(useTravelStore());
const { t } = usei18n();

const toStatItem = (value: number, labelKey: string, total?: number): StatItem => ({
  value,
  total,
  label: t(labelKey, { count: total ?? value }),
});

const stats = computed((): StatItem[] => {
  if (props.view === 'world') {
    return [
      toStatItem(countries.value.length, 'countries'),
      toStatItem(countries.value.reduce((sum, c) => sum + c.cities.length, 0), 'cities'),
      toStatItem(props.trips.length, 'trips'),
      toStatItem(props.trips.reduce((sum, trip) => sum + daySpan(trip), 0), 'days'),
    ];
  }

  if (props.view === 'country' && props.country) {
    const countryTrips = tripsForCountry(props.trips, props.country.iso3);
    const subdivisionMeta = COUNTRY_SUBDIVISION_META[props.country.iso3];
    const items: StatItem[] = [];
    if (subdivisionMeta && props.country.regions.length > 0) {
      items.push(toStatItem(props.country.regions.length, subdivisionMeta.label, subdivisionMeta.total));
    }
    items.push(
      toStatItem(props.country.cities.length, 'cities'),
      toStatItem(countryTrips.length, 'trips'),
      toStatItem(props.countryDayCount ?? 0, 'days'),
    );
    return items;
  }

  if (props.view === 'trip' && props.trip) {
    const items: StatItem[] = [];
    if (props.multiCountry) {
      items.push(toStatItem(props.trip.countries.length, 'countries'));
    } else {
      const subdivisionMeta = COUNTRY_SUBDIVISION_META[props.trip.countries[0] ?? ''];
      if (subdivisionMeta && (props.tripRegionCount ?? 0) > 0) {
        items.push(toStatItem(props.tripRegionCount ?? 0, subdivisionMeta.label));
      }
    }
    items.push(
      toStatItem(props.tripCityCount ?? 0, 'cities'),
      toStatItem(daySpan(props.trip), 'days'),
      toStatItem(props.tripPhotoCount ?? 0, 'photos'),
    );
    return items;
  }

  return [];
});
</script>

<template>
  <ul class="travel-stats">
    <li v-for="stat in stats" :key="stat.label" class="travel-stats__item">
      <span class="travel-stats__num">{{ stat.value }}</span>
      <span v-if="stat.total != null" class="travel-stats__total">/{{ stat.total }}</span>
      {{ stat.label }}
    </li>
  </ul>
</template>

<style scoped lang="scss">
.travel-stats {
  display: flex;
  flex-wrap: wrap;
  list-style: none;
  padding: 0;
  color: $text-secondary;

  &__item + &__item::before {
    content: '·';
    margin: 0 rem(8);
  }

  &__num {
    color: $text;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  &__total {
    font-variant-numeric: tabular-nums;
  }
}
</style>
