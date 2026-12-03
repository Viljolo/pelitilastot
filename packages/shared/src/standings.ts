import type { StandingRow } from './types.js';

const CONF_ORDER = ['Eastern', 'Western'];
const DIV_ORDER = ['Atlantic', 'Metropolitan', 'Central', 'Pacific'];

const CONF_LABEL: Record<string, string> = {
  Eastern: 'Itäinen konferenssi',
  Western: 'Läntinen konferenssi',
};

const DIV_LABEL: Record<string, string> = {
  Atlantic: 'Atlantti',
  Metropolitan: 'Metropolitaani',
  Central: 'Keskinen',
  Pacific: 'Tyynenmeren',
};

export interface NhlDivisionGroup {
  division: string;
  label: string;
  rows: StandingRow[];
}

export interface NhlConferenceGroup {
  conference: string;
  label: string;
  divisions: NhlDivisionGroup[];
  wildcard: StandingRow[];
}

export function groupNhlStandings(rows: StandingRow[]): NhlConferenceGroup[] {
  const conferences = [...new Set(rows.map((row) => row.conference).filter(Boolean) as string[])];
  conferences.sort((a, b) => {
    const ai = CONF_ORDER.indexOf(a);
    const bi = CONF_ORDER.indexOf(b);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  return conferences.map((conference) => {
    const inConference = rows.filter((row) => row.conference === conference);
    const divisionNames = [...new Set(inConference.map((row) => row.division).filter(Boolean) as string[])];
    divisionNames.sort((a, b) => {
      const ai = DIV_ORDER.indexOf(a);
      const bi = DIV_ORDER.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    const divisions = divisionNames.map((division) => ({
      division,
      label: DIV_LABEL[division] ?? division,
      rows: inConference
        .filter((row) => row.division === division)
        .sort((a, b) => (a.divisionSequence ?? a.rank) - (b.divisionSequence ?? b.rank)),
    }));
    const wildcard = inConference
      .filter((row) => (row.wildcardSequence ?? 0) > 0)
      .sort((a, b) => (a.wildcardSequence ?? 0) - (b.wildcardSequence ?? 0));
    return {
      conference,
      label: CONF_LABEL[conference] ?? conference,
      divisions,
      wildcard,
    };
  });
}
