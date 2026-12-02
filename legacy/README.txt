GPC OPIC CHOIR - how to use
=======================

Start:  double-click "Start GPC Opic Choir.command"
        (first time on a Mac: right-click it > Open > Open, because macOS
        asks about files downloaded or made outside the App Store)
        Your browser opens at http://127.0.0.1:8765
Stop:   close the Terminal window that opened.

Data is stored in your local MongoDB (127.0.0.1:27017), database "choir_care". Nothing goes online.
Back it up from Settings and export > Full backup (.json). Restore: .venv/bin/python app.py --restore FILE.json

Care Tuesday:  Care Tuesday > pick the date > Create and randomize > Copy each group.
Events:        Events > create (e.g. "AEJ (Saturday)" + "Holy Ghost Service (Sunday)")
               > click ticks > pick "Tick list" or "Attendance" > Copy for WhatsApp.
People:        add new choristers/volunteers, set voice part, status, leader/caller.
               Status "On hold" or "Inactive" keeps someone off call lists and new events.
