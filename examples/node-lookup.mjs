import { readFileSync } from 'node:fs';

function load(filename) {
  const url = new URL(`../data/json/${filename}`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8'));
}

function main(args) {
  const [zip = '90012'] = args;
  if (args.length > 1 || !/^[0-9]{5}$/.test(zip)) {
    console.error('Usage: node examples/node-lookup.mjs [ZIP]\nZIP must be exactly five digits, for example 00601.');
    return 2;
  }

  const match = load('us-zip-districts.json').zips[zip];
  if (!match) {
    console.error(`ZIP ${zip} has no match in the Census ZIP Code Tabulation Area (ZCTA) data. Not every postal ZIP has a ZCTA.`);
    return 1;
  }

  const officials = load('us-officials.json');
  const districts = match.split(',');
  console.log(`ZIP ${zip} | Officials as of ${officials.asOfDate}`);
  if (districts.length > 1) {
    console.log('This ZIP spans multiple congressional districts. Use your street address to identify yours.');
  }

  const codes = new Set(districts.map(district => district.split('-')[0]));
  for (const code of codes) {
    const jurisdiction = officials.states[code] ?? officials.territories[code];
    const type = { state: 'State', federal_district: 'D.C.', territory: 'Territory' }[jurisdiction.jurisdictionType ?? 'state'];
    console.log(`\n${type}: ${jurisdiction.name} (${code})`);
    console.log(`  Governor: ${jurisdiction.governorUscisAnswer ?? jurisdiction.governor.name}`);
    if (jurisdiction.mayor) console.log(`  Mayor: ${jurisdiction.mayor.name}`);
    console.log(`  Capital: ${jurisdiction.capitalUscisAnswer ?? jurisdiction.capital}`);
    const senators = jurisdiction.senatorsUscisAnswer ?? jurisdiction.senators.map(senator => senator.name).join(', ');
    console.log(`  U.S. Senators: ${senators}`);

    for (const district of districts.filter(district => district.startsWith(`${code}-`))) {
      const seat = officials.houseRepresentatives[district] ?? officials.territorialDelegates[district];
      const office = seat.votingMember ? 'Representative' : `${seat.districtLabel} (nonvoting)`;
      const answer = seat.status === 'vacant' ? seat.vacancyNote : seat.name;
      console.log(`  Congressional district ${district} | ${office}: ${answer}`);
    }
  }

  const { president, vicePresident, speakerOfHouse, chiefJustice } = officials.federal;
  console.log('\nFederal answers');
  console.log(`  President: ${president.name}`);
  console.log(`  Vice President: ${vicePresident.name}`);
  console.log(`  Speaker of the House: ${speakerOfHouse.name}`);
  console.log(`  Chief Justice: ${chiefJustice.name}`);

  const { version, questions } = load('uscis-2025-128.json');
  const count = questions.filter(question => question.is6520Exempt).length;
  const first = questions.find(question => question.number === 1);
  console.log(`\n${version} civics test: ${count} of ${questions.length} questions are designated for 65/20 special consideration.`);
  console.log(`  Question #1: ${first.question}`);
  console.log(`  Accepted answers: ${first.acceptedAnswers.join(' | ')}`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
