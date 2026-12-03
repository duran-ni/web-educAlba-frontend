<template>
  <section class="workshops-calendar">
    <div class="workshops-calendar__months">
      <div v-for="monthData in months" :key="monthData.key" class="workshops-calendar__month">
        <h2 class="workshops-calendar__heading">{{ monthData.label }}</h2>

        <div class="workshops-calendar__grid workshops-calendar__grid--weekdays">
          <span v-for="weekday in WEEKDAY_LABELS" :key="weekday" class="workshops-calendar__weekday">
            {{ weekday }}
          </span>
        </div>

        <div class="workshops-calendar__grid">
          <span
            v-for="blank in monthData.leadingBlanks"
            :key="`blank-${monthData.key}-${blank}`"
            class="workshops-calendar__day workshops-calendar__day--empty"
          ></span>

          <button
            v-for="day in monthData.daysInMonth"
            :key="day"
            type="button"
            class="workshops-calendar__day"
            :class="{ 'workshops-calendar__day--marked': monthData.workshopsByDay[day] }"
            :aria-label="dayAriaLabel(monthData, day)"
            @mouseenter="hoveredDayKey = dayKey(monthData, day)"
            @mouseleave="hoveredDayKey = null"
            @click="toggleSelectedDay(monthData, day)"
          >
            {{ day }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="activeDayWorkshops.length > 0" class="workshops-calendar__detail">
      <article
        v-for="workshop in activeDayWorkshops"
        :key="workshop.id"
        class="workshops-calendar__detail-item"
      >
        <p class="workshops-calendar__detail-name">{{ workshop.name }}</p>
        <p class="workshops-calendar__detail-time">{{ formatWorkshopTime(workshop.time) }}</p>
        <p class="workshops-calendar__detail-description">{{ workshop.description }}</p>
      </article>
    </div>

    <p v-else class="workshops-calendar__hint">
      Pulsa o pasa el cursor sobre un día marcado para ver el taller.
    </p>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { fetchWorkshops } from '@/services/workshops'
import { formatWorkshopTime } from '../../utils/formatWorkshopTime'

const WEEKDAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

// La dueña de la academia programa los talleres con una vista de cara a
// unos 3 meses, así que el calendario muestra el mes en curso y los dos
// siguientes, en vez de uno solo
const MONTHS_TO_SHOW = 3

const today = new Date()

// Nombre del mes en español, con la primera letra en mayúscula
// ("octubre" -> "Octubre 2026"). Se formatea el mes y el año por separado,
// en vez de usar el formato combinado de Intl, para no arrastrar el "de"
// que añade por defecto (p.ej. "octubre de 2026").
function monthLabelFor(date) {
  const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(date)
  const capitalizedMonthName = monthName.charAt(0).toUpperCase() + monthName.slice(1)
  return `${capitalizedMonthName} ${date.getFullYear()}`
}

// Construye los datos de un mes a partir de su desplazamiento respecto al
// mes en curso (0 = este mes, 1 = el siguiente, 2 = el de después...)
function buildMonth(offset) {
  const monthDate = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()

  // Número de días que tiene el mes (día 0 del mes siguiente = último día de este mes)
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  // Día de la semana del día 1 del mes, convertido para que la semana empiece en lunes
  // (Date.getDay() devuelve domingo = 0, lunes = 1... aquí lo reindexamos a lunes = 0)
  const firstWeekday = new Date(year, month, 1).getDay()
  const leadingBlanks = (firstWeekday + 6) % 7

  // Agrupa los talleres de este mes por día del mes,
  // ya que puede haber más de un taller el mismo día
  const workshopsByDay = {}
  workshops.value.forEach((workshop) => {
    const [workshopYear, workshopMonth, workshopDay] = workshop.date.split('-').map(Number)

    if (workshopYear === year && workshopMonth - 1 === month) {
      if (!workshopsByDay[workshopDay]) {
        workshopsByDay[workshopDay] = []
      }
      workshopsByDay[workshopDay].push(workshop)
    }
  })

  return {
    // Identifica el mes de forma única (dos meses distintos nunca comparten
    // año+mes), para poder diferenciar el día 15 de octubre del día 15 de
    // noviembre a la hora de marcar el día activo
    key: `${year}-${month}`,
    label: monthLabelFor(monthDate),
    year,
    month,
    daysInMonth,
    leadingBlanks,
    workshopsByDay,
  }
}

const workshops = ref([])

onMounted(async () => {
  try {
    const response = await fetchWorkshops()
    workshops.value = response.data
  } catch {
    workshops.value = []
  }
})

const months = computed(() =>
  Array.from({ length: MONTHS_TO_SHOW }, (_, offset) => buildMonth(offset))
)

// Clave única de un día concreto dentro de un mes concreto (p.ej. "2026-9-15"),
// necesaria porque el mismo número de día se repite en los 3 meses mostrados
function dayKey(monthData, day) {
  return `${monthData.key}-${day}`
}

const hoveredDayKey = ref(null)
const selectedDayKey = ref(null)

function toggleSelectedDay(monthData, day) {
  const key = dayKey(monthData, day)
  selectedDayKey.value = selectedDayKey.value === key ? null : key
}

// Mapa plano con los talleres de todos los meses mostrados, indexados por
// la misma clave única que identifica un día dentro de un mes concreto
const workshopsByDayKey = computed(() => {
  const map = {}

  months.value.forEach((monthData) => {
    Object.entries(monthData.workshopsByDay).forEach(([day, dayWorkshops]) => {
      map[dayKey(monthData, day)] = dayWorkshops
    })
  })

  return map
})

// El día activo es el que está bajo el cursor; si no hay ninguno, el último pulsado
const activeDayKey = computed(() => hoveredDayKey.value ?? selectedDayKey.value)
const activeDayWorkshops = computed(() =>
  activeDayKey.value ? (workshopsByDayKey.value[activeDayKey.value] ?? []) : []
)

function dayAriaLabel(monthData, day) {
  const dayWorkshops = monthData.workshopsByDay[day]
  return dayWorkshops
    ? `Día ${day}, con taller: ${dayWorkshops.map((workshop) => workshop.name).join(', ')}`
    : `Día ${day}, sin talleres`
}
</script>

<style lang="scss">
.workshops-calendar {
  max-width: 52rem;
  margin: 0 auto;
  padding: 1.5rem;
  background-color: $color-background-alt;
  @include doodle-frame;

  @include respond-to(desktop) {
    max-width: 68rem;
  }

  &__months {
    display: grid;
    grid-template-columns: 1fr;
    gap: 2.5rem;

    @include respond-to(desktop) {
      grid-template-columns: repeat(3, 1fr);
      gap: 1.5rem;
    }
  }

  &__heading {
    margin: 0 0 2.5rem;
    font-family: $font-doodle;
    font-size: 1.5rem;
    color: $color-primary;
    text-align: center;
    text-transform: capitalize;
  }

  &__grid {
    max-width: 35rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 0.35rem;
    text-align: center;
  }

  &__grid--weekdays {
    margin-bottom: 0.5rem;
  }

  &__weekday {
    font-family: $font-heading;
    font-size: 0.75rem;
    font-weight: 900;
    color: $color-text-dark;
  }

  &__day {
    aspect-ratio: 1 / 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid $color-background-soft;
    border-radius: 0.375rem;
    background-color: $color-background-soft;
    font-family: $font-body;
    font-size: 0.8rem;
    color: $color-text-dark;
    cursor: default;

    &--empty {
      border-color: transparent;
      background-color: transparent;
    }

    &--marked {
      background-color: $color-accent-pink-medium;
      border-color: $color-accent-pink-medium;
      color: $color-background;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.15s ease;

      &:hover,
      &:focus-visible {
        transform: scale(1.1);
        outline: none;
      }
    }
  }

  &__detail {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 2px dashed $color-text-dark;
  }

  &__detail-name {
    margin: 0;
    font-family: $font-heading;
    font-weight: 600;
    color: $color-primary;
  }

  &__detail-time {
    margin: 0.25rem 0 0;
    font-family: $font-heading;
    font-size: 0.875rem;
    font-weight: 600;
    color: $color-text-dark;
    opacity: 0.8;
  }

  &__detail-description {
    margin: 0.25rem 0 0;
    color: $color-text-dark;
  }

  &__hint {
    margin: 1.5rem 0 0;
    text-align: center;
    font-size: 0.875rem;
    color: $color-text-dark;
    opacity: 0.7;
  }
}
</style>
