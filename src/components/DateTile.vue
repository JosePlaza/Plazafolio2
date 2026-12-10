<script setup>
// Fecha en baldosa: número del día y día de la semana abreviado (28 / MAR)
import { computed } from 'vue'
import { weekday } from '../lib/format'
const props = defineProps({ date: String })
const day = computed(() => +String(props.date).slice(8, 10))
const wd = computed(() => weekday(props.date))
</script>

<template>
  <span class="pf-date" :title="date"><b class="pf-num">{{ day }}</b><small>{{ wd }}</small></span>
</template>
