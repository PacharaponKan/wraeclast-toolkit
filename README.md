# Wraeclast Toolkit

เครื่องมือภาษาไทยสำหรับ Path of Exile 2 มี Weapon DPS, Gear Compare, Regex Builder และ Base Items เปิดเว็บแล้วใช้ได้เลย ข้อมูลไอเทมที่วางและ Preset จะเก็บในเบราว์เซอร์ของแต่ละคน

## อัปเดตเว็บ

เมื่อมีการบันทึกการแก้ไขในสาขา `main` GitHub Actions จะสร้างเว็บใหม่ให้ ลิงก์ที่ส่งให้เพื่อนใช้ได้ต่อจากเดิม ทุกวันประมาณ 03:17 น. ตามเวลาไทย ระบบจะดึงข้อมูล Base Items จาก [RePoE](https://repoe-fork.github.io/poe2/) แล้วเผยแพร่ หากแหล่งข้อมูลหรือการตรวจข้อมูลมีปัญหา เว็บที่เปิดอยู่จะใช้ชุดที่เผยแพร่ล่าสุด

GitHub อาจหยุดงานตามเวลาถ้าคลังโค้ดสาธารณะไม่มีความเคลื่อนไหว 60 วัน เข้า **Actions → Publish Wraeclast Toolkit** เพื่อเปิดงานอีกครั้ง หากต้องการอัปเดตทันทีให้กด **Run workflow** หลังเปิดงานแล้ว [เอกสาร GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

ข้อมูลที่อัปเดตทุกครั้งที่สร้างเว็บ

- RePoE ให้ข้อมูลไอเทม ตารางดาเมจแยกตามเลเวล มานา Spirit ประเภทสกิล และกฎของ Support Gem ผ่าน catalog.cjs
- Path of Building Community PoE2 ให้ข้อมูลผังเวอร์ชันตัวเลขล่าสุดจาก TreeData รวมคลาส โหนด เส้นเชื่อม ตัวเลือก และพิกัดภาพจาก commit เดียวกัน
- refresh.cjs ตรวจความครบถ้วนก่อนเปลี่ยนไฟล์ใน site หากตรวจไม่ผ่าน GitHub Actions จะหยุดก่อนเผยแพร่ เว็บเดิมยังใช้ได้
- ดูแหล่งข้อมูลที่ฝังในหน้าเว็บจาก bp-data (version, commit) และ base-data (version, sourceCommit) ไฟล์ index.html ใน Git เป็นข้อมูลตั้งต้น

กลไกใหม่ที่ต้องเพิ่มสูตรใน JavaScript การตีความข้อความม็อดใหม่ และคำแปลในเครื่องยังต้องปรับโค้ดเอง

## Automatic PoB2 DPS

The planner automatically calculates combined DPS, hit and damage over time for the selected stat set in a reusable Wasmoon worker after a build change. Toolkit supplies the temporary estimate and fallback. The worker resets the PoB build between runs. The input stays in the browser. It uses the primary skill group, default PoB configuration, English gear auto-equipped by PoB and allocated node IDs. Custom mitigation, manual overrides, unmatched skill parts, quality, non-reserving secondary skill groups and passive choices are not mirrored. Hit DPS excludes DoT.

Pages checks out the same PoB2 revision as the tree. pack.cjs adapts Lua syntax and omits the item browser preload. bridge.lua supplies compatibility functions for Lua 5.4 and uses HeadlessWrapper. Eleven fixtures and two repeated runs check hit scaling, weapon breakdowns, Ignite, separate Essence Drain stat sets, defence, armour swaps, passive allocation, Spirit reservation and build isolation. CombinedDPS and TotalDotDPS come directly from PoB. Separate stat sets are not added together. A failed build prevents deployment. See pob-licenses.txt on the deployed site for notices.

Local build with a PoB2 checkout in ../pob-engine

    npm ci --ignore-scripts
    node pack.cjs ../pob-engine ../stage-pob
    node check-engine.cjs ../stage-pob

For a native reference, pass a clean third directory to pack.cjs, save a fixture as request.json in its src subdirectory, then run bridge.lua from there with Lua 5.4 and CI=true.

The live sidebar reads PoB2 character outputs including TotalEHP, per-type MaximumHitTaken and SpiritUnreserved. It uses the default enemy and supports a build with no selected skill. The manual defence controls apply only to Toolkit fallback. An imported snapshot remains separate.
