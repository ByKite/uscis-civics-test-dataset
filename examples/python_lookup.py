import json
from pathlib import Path
import sys


def load(filename):
    path = Path(__file__).resolve().parents[1] / "data" / "json" / filename
    return json.loads(path.read_text(encoding="utf-8"))


def main(args):
    zip_code = args[0] if args else "90012"
    if len(args) > 1 or len(zip_code) != 5 or not (zip_code.isascii() and zip_code.isdigit()):
        print("Usage: python examples/python_lookup.py [ZIP]\n"
              "ZIP must be exactly five digits, for example 00601.", file=sys.stderr)
        return 2

    match = load("us-zip-districts.json")["zips"].get(zip_code)
    if not match:
        print(f"ZIP {zip_code} has no match in the Census ZIP Code Tabulation Area (ZCTA) data. "
              "Not every postal ZIP has a ZCTA.", file=sys.stderr)
        return 1

    officials = load("us-officials.json")
    districts = match.split(",")
    print(f"ZIP {zip_code} | Officials as of {officials['asOfDate']}")
    if len(districts) > 1:
        print("This ZIP spans multiple congressional districts. Use your street address to identify yours.")

    districts_by_code = {}
    for district in districts:
        code = district.split("-")[0]
        districts_by_code.setdefault(code, []).append(district)

    for code, local_districts in districts_by_code.items():
        jurisdiction = officials["states"].get(code) or officials["territories"][code]
        types = {"state": "State", "federal_district": "D.C.", "territory": "Territory"}
        label = types[jurisdiction.get("jurisdictionType", "state")]
        print(f"\n{label}: {jurisdiction['name']} ({code})")
        governor = jurisdiction.get("governorUscisAnswer") or jurisdiction["governor"]["name"]
        print(f"  Governor: {governor}")
        if jurisdiction.get("mayor"):
            print(f"  Mayor: {jurisdiction['mayor']['name']}")
        print(f"  Capital: {jurisdiction.get('capitalUscisAnswer') or jurisdiction['capital']}")
        senators = jurisdiction.get("senatorsUscisAnswer") or ", ".join(s["name"] for s in jurisdiction["senators"])
        print(f"  U.S. Senators: {senators}")

        for district in local_districts:
            seat = officials["houseRepresentatives"].get(district) or officials["territorialDelegates"][district]
            office = "Representative" if seat["votingMember"] else f"{seat['districtLabel']} (nonvoting)"
            answer = seat["vacancyNote"] if seat["status"] == "vacant" else seat["name"]
            print(f"  Congressional district {district} | {office}: {answer}")

    federal = officials["federal"]
    print("\nFederal answers")
    print(f"  President: {federal['president']['name']}")
    print(f"  Vice President: {federal['vicePresident']['name']}")
    print(f"  Speaker of the House: {federal['speakerOfHouse']['name']}")
    print(f"  Chief Justice: {federal['chiefJustice']['name']}")

    test = load("uscis-2025-128.json")
    questions = test["questions"]
    count = sum(question["is6520Exempt"] for question in questions)
    first = next(question for question in questions if question["number"] == 1)
    print(f"\n{test['version']} civics test: {count} of {len(questions)} questions "
          "are designated for 65/20 special consideration.")
    print(f"  Question #1: {first['question']}")
    print(f"  Accepted answers: {' | '.join(first['acceptedAnswers'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
