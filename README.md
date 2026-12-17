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
