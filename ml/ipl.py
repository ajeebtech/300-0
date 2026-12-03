"""The IPL edition at /ipl: every franchise in every season. See league.py for the pipeline.

Run as `cd ml && python3 ipl.py dataset context fit export` with Cricsheet's IPL matches in
ml/data/ipl/raw/matches and the franchise-season Wikipedia pages in ml/data/ipl/raw/wiki/teams.
"""
import re
import sys

from league import League, main

TEAM_CODES = {
    "Chennai Super Kings": "CSK", "Deccan Chargers": "DEC", "Delhi Capitals": "DC", "Delhi Daredevils": "DC",
    "Gujarat Lions": "GL", "Gujarat Titans": "GT", "Kings XI Punjab": "PBKS", "Kochi Tuskers Kerala": "KTK",
    "Kolkata Knight Riders": "KKR", "Lucknow Super Giants": "LSG", "Mumbai Indians": "MI", "Pune Warriors": "PWI",
    "Punjab Kings": "PBKS", "Rajasthan Royals": "RR", "Rising Pune Supergiant": "RPS", "Rising Pune Supergiants": "RPS",
    "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB", "Sunrisers Hyderabad": "SRH",
}
# Afghanistan's internationals are withheld from Cricsheet's T20I data, and a few
# overseas players never played a T20I at all.
AFGHANS = {
    "Noor Ahmad", "Mohammad Nabi", "Azmatullah Omarzai", "Mujeeb Ur Rahman", "Naveen-ul-Haq", "Rahmanullah Gurbaz",
    "Fazalhaq Farooqi", "AM Ghazanfar", "Gulbadin Naib", "Sediqullah Atal", "Karim Janat",
}
OVERSEAS_EXTRA = AFGHANS | {
    "SK Warne", "Azhar Mahmood", "RJ Quiney", "AC Blizzard", "LA Carseldine", "DJ Thornely", "DJ Harris",
    "JPR Scantlebury-Searles", "T Kohler-Cadmore", "DNT Zoysa", "D du Preez", "DA Payne", "DS Lehmann", "MG Neser",
    "GR Napier", "NJ Rimmington", "GC Viljoen", "AB McDonald", "KK Cooper", "DJ Jacobs",
}
# Seasons whose Wikipedia franchise page is missing or names no usable captain.
CAPTAINS = {
    (2008, "Deccan Chargers"): "VVS Laxman",
    (2011, "Kochi Tuskers Kerala"): "Mahela Jayawardene",
    (2011, "Pune Warriors"): "Yuvraj Singh",
    (2012, "Pune Warriors"): "Sourav Ganguly",
    (2013, "Pune Warriors"): "Angelo Mathews",
    (2016, "Rising Pune Supergiants"): "MS Dhoni",
    (2023, "Rajasthan Royals"): "Sanju Samson",
    (2024, "Punjab Kings"): "Shikhar Dhawan",
}


def captains(lg):
    """First captain named in each franchise season's Wikipedia infobox."""
    found = {}
    for path in (lg.raw / "wiki" / "teams").glob("*.wiki"):
        year, team = path.stem.split(" ", 1)
        line = re.search(r"^\s*\|\s*captain\s*=\s*(.*?)(?=\n\s*\|\s*\w[\w ]*=|\n\s*}})", path.read_text(), flags=re.M | re.I | re.S)
        link = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", line.group(1)) if line else None
        if link:
            found[(int(year), team)] = re.sub(r"\s*\(.*?\)", "", link.group(2) or link.group(1)).strip()
    return {**found, **CAPTAINS}


IPL = League(
    key="ipl",
    name="IPL",
    home="India",
    team_codes=TEAM_CODES,
    # Renamed franchises play under their current name in every season.
    current_name={"Delhi Daredevils": "Delhi Capitals", "Kings XI Punjab": "Punjab Kings"},
    edition=lambda info: int(str(info["dates"][0])[:4]),
    captains=captains,
    overseas_extra=OVERSEAS_EXTRA,
    # Indian domestic players who later played T20Is for another country.
    local={"S Sohal", "AD Nath", "S Rana", "Harpreet Singh", "Jaskaran Singh", "Harmeet Singh"},
    keepers={"Rahmanullah Gurbaz", "Abishek Porel"},
)

if __name__ == "__main__":
    main(IPL, sys.argv[1:])
