import { describe, it, expect } from 'vitest';
import { joinLinks, mergeEvents, occursOn, period, shift } from './agenda';

const event = {id:'g1', name:'Review', date:'2026-12-13T10:00:00+02:00', links:['https://meet.google.com/abc-defg-hij']};

describe('personal calendar', () => {
  it('keeps all-day and multi-day boundaries local and exclusive', () => {
    const all = {...event,date:'2026-12-13',end:'2026-12-15'};
    const day = new Date(2026,11,13);
    expect([-1,0,1,2].map(n=>occursOn(all,shift(day,n)))).toEqual([false,true,true,false]);
  });
  it('deduplicates invitations across sources while keeping recurring instances', () => {
    const result = mergeEvents([{source:'google-calendar',items:[event]}, {source:'microsoft-calendar',
      items:[{...event,id:'m1',date:'2026-12-13T08:00:00Z'}, {...event,id:'m2',date:'2026-12-20T08:00:00Z'}]}]);
    expect(result).toHaveLength(2);
    expect(result[0].sources).toEqual(['google-calendar','microsoft-calendar']);
  });
  it('keeps unrelated events with the same title separate', () => {
    expect(mergeEvents([{source:'google-calendar',items:[{...event,links:[]},{...event,id:'b',links:[]}]}])).toHaveLength(2);
  });
  it('rejects unsafe links and retains passcodes', () => {
    const url='https://us02web.zoom.us/j/123456789?pwd=test';
    expect(joinLinks({...event,links:[url,url,'https://zoom.us.invalid/j/123456789','javascript:alert(1)']})).toEqual([{platform:'Zoom',href:url}]);
  });
  it('spans leap years and month rollover without fixed duration math', () => {
    const feb = period(new Date(2028,1,29),'Month');
    expect(shift(feb.end,-1).getDate()).toBe(29);
    const week=period(new Date(2026,11,31),'Week');
    expect(week.start.getDay()).toBe(0);
    expect(week.end.getFullYear()).toBe(2027);
    expect(period(new Date(2026,11,31),'Day').end.getDate()).toBe(1);
  });
});
