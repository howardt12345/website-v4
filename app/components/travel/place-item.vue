<script setup lang="ts">
import type { TravelPlace } from '~/types/travel';

interface Props {
  place: TravelPlace;
  index: number;
  active: boolean;
  photoCount: number;
}

defineProps<Props>();
defineEmits<{ pick: [index: number] }>();
</script>

<template>
  <v-list-item
    :active
    active-color="primary"
    rounded="lg"
    class="place-item"
    @click="$emit('pick', index)"
  >
    <template #prepend>
      <v-avatar
        :color="active ? 'primary' : undefined"
        :variant="active ? 'flat' : 'outlined'"
        size="22"
        class="place-item__num"
      >
        {{ index + 1 }}
      </v-avatar>
    </template>

    <v-list-item-title class="place-item__name">{{ place.name }}</v-list-item-title>
    <v-list-item-subtitle v-if="photoCount > 0" class="place-item__count">
      <span v-text="$t('{{n}} photos', { n: photoCount, count: photoCount })" />
    </v-list-item-subtitle>
  </v-list-item>
</template>

<style scoped lang="scss">
.place-item {
  &__num {
    font-size: rem(11);
    font-weight: 600;
    margin-right: rem(12);
  }

  &__name {
    font-size: rem(14);
    white-space: normal;
  }

  &__count {
    font-size: rem(12);
  }
}
</style>
