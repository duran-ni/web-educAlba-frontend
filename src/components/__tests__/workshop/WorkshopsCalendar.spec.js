import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

import WorkshopsCalendar from '../../workshop/WorkshopsCalendar.vue'
import { fetchWorkshops } from '@/services/workshops'

vi.mock('@/services/workshops', () => ({
  fetchWorkshops: vi.fn(),
}))

// Fecha fija para que el test no dependa del día real en que se ejecute:
// 1 de octubre de 2026 es un jueves, así que el mes tiene 3 huecos antes del día 1
// (lunes, martes y miércoles) y 31 días en total. Noviembre 2026 empieza en
// domingo (6 huecos, 30 días) y diciembre 2026 empieza en martes (1 hueco, 31 días).
const FIXED_TODAY = new Date(2026, 9, 1, 12, 0, 0)

// Por defecto busca dentro del primer mes mostrado (el mes en curso), que es
// donde caen casi todas las fechas de prueba de este archivo
function findDayButton(wrapper, day, monthIndex = 0) {
  const monthBlocks = wrapper.findAll('.workshops-calendar__month')
  return monthBlocks[monthIndex].findAll('button').find((button) => button.text() === String(day))
}

describe('WorkshopsCalendar.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_TODAY)
    fetchWorkshops.mockResolvedValue({ status: 200, data: [] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('shows the current month and the next two, each with the correct number of days', async () => {
    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const headings = wrapper.findAll('.workshops-calendar__heading').map((heading) => heading.text())
    expect(headings).toEqual(['Octubre 2026', 'Noviembre 2026', 'Diciembre 2026'])

    const monthBlocks = wrapper.findAll('.workshops-calendar__month')
    expect(monthBlocks).toHaveLength(3)

    expect(monthBlocks[0].findAll('button')).toHaveLength(31)
    expect(monthBlocks[1].findAll('button')).toHaveLength(30)
    expect(monthBlocks[2].findAll('button')).toHaveLength(31)

    expect(monthBlocks[0].findAll('.workshops-calendar__day--empty')).toHaveLength(3)
    expect(monthBlocks[1].findAll('.workshops-calendar__day--empty')).toHaveLength(6)
    expect(monthBlocks[2].findAll('.workshops-calendar__day--empty')).toHaveLength(1)
  })

  it('marks only the days that have an active workshop', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Manos a la obra',
          description: 'Un taller sensorial.',
          date: '2026-10-24',
          time: '11:00:00',
          recommendedAge: '1-2 años',
          room: null,
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    expect(findDayButton(wrapper, 24).classes()).toContain('workshops-calendar__day--marked')
    expect(findDayButton(wrapper, 10).classes()).not.toContain('workshops-calendar__day--marked')
  })

  it('groups two workshops that fall on the same day', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Manos a la obra',
          description: 'Un taller sensorial.',
          date: '2026-10-24',
          time: '11:00:00',
          active: true,
        },
        {
          id: 2,
          name: 'Cuentacuentos',
          description: 'Un taller de narración.',
          date: '2026-10-24',
          time: '17:00:00',
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const day24 = findDayButton(wrapper, 24)
    await day24.trigger('mouseenter')

    expect(wrapper.text()).toContain('Manos a la obra')
    expect(wrapper.text()).toContain('Cuentacuentos')
    expect(wrapper.findAll('.workshops-calendar__detail-item')).toHaveLength(2)
  })

  it('also marks a workshop that falls in one of the next two months', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Taller de noviembre',
          description: 'Un mes por delante.',
          date: '2026-11-05',
          time: '11:00:00',
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    expect(findDayButton(wrapper, 5, 1).classes()).toContain('workshops-calendar__day--marked')
  })

  it('does not mark a workshop that falls outside the 3-month window shown', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Taller lejano',
          description: 'Demasiado adelante para mostrarse.',
          date: '2027-01-05',
          time: '11:00:00',
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    expect(wrapper.findAll('.workshops-calendar__day--marked')).toHaveLength(0)
  })

  it('does not mix up the same day number across different months', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Taller de octubre',
          description: 'Este es el de octubre.',
          date: '2026-10-24',
          time: '11:00:00',
          active: true,
        },
        {
          id: 2,
          name: 'Taller de diciembre',
          description: 'Este es el de diciembre.',
          date: '2026-12-24',
          time: '17:00:00',
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const octoberDay24 = findDayButton(wrapper, 24, 0)
    const decemberDay24 = findDayButton(wrapper, 24, 2)

    await octoberDay24.trigger('mouseenter')
    expect(wrapper.text()).toContain('Taller de octubre')
    expect(wrapper.text()).not.toContain('Taller de diciembre')
    await octoberDay24.trigger('mouseleave')

    await decemberDay24.trigger('mouseenter')
    expect(wrapper.text()).toContain('Taller de diciembre')
    expect(wrapper.text()).not.toContain('Taller de octubre')
  })

  it('shows the workshop detail (including its time) on hover, and hides it again when the cursor leaves', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Manos a la obra',
          description: 'Un taller sensorial.',
          date: '2026-10-24',
          time: '11:00:00',
          recommendedAge: '1-2 años',
          room: null,
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const day24 = findDayButton(wrapper, 24)

    await day24.trigger('mouseenter')
    expect(wrapper.text()).toContain('Manos a la obra')
    expect(wrapper.text()).toContain('11:00 h')

    await day24.trigger('mouseleave')
    expect(wrapper.text()).not.toContain('Manos a la obra')
  })

  it('shows the hint message when hovering a day with no workshop', async () => {
    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const day10 = findDayButton(wrapper, 10)
    await day10.trigger('mouseenter')

    expect(wrapper.find('.workshops-calendar__detail').exists()).toBe(false)
    expect(wrapper.text()).toContain(
      'Pulsa o pasa el cursor sobre un día marcado para ver el taller.'
    )
  })

  it('keeps the workshop detail visible after a click, even once the cursor leaves', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Manos a la obra',
          description: 'Un taller sensorial.',
          date: '2026-10-24',
          time: '11:00:00',
          recommendedAge: '1-2 años',
          room: null,
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const day24 = findDayButton(wrapper, 24)

    await day24.trigger('click')
    await day24.trigger('mouseleave')

    expect(wrapper.text()).toContain('Manos a la obra')
  })

  it('deselects the day when it is clicked a second time', async () => {
    fetchWorkshops.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 1,
          name: 'Manos a la obra',
          description: 'Un taller sensorial.',
          date: '2026-10-24',
          time: '11:00:00',
          active: true,
        },
      ],
    })

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    const day24 = findDayButton(wrapper, 24)

    await day24.trigger('click')
    expect(wrapper.text()).toContain('Manos a la obra')

    await day24.trigger('click')
    await day24.trigger('mouseleave')
    expect(wrapper.text()).not.toContain('Manos a la obra')
  })

  it('shows no marked days when the workshops fail to load', async () => {
    fetchWorkshops.mockRejectedValueOnce(new Error('network error'))

    const wrapper = mount(WorkshopsCalendar)
    await flushPromises()

    expect(wrapper.findAll('.workshops-calendar__day--marked')).toHaveLength(0)
  })
})
