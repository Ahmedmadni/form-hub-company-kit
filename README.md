# Form Hub Company Kit

لدي فكرة مشروع وبرنامج لاعداد النماذج الادارية للشركة مثل نموذج طلب صرف او نموذج طلب شراء او نموذج امر شراء او نموذج عرض سعر ....الخ. نظام داخلي للموظفين يكون في تصنيفات الطلبات والنماذج مثل نماذج الموارد البشرية ونماذج المالي....الخ، مع الالتزام التام بألوان الهوية والتصميم والخط المرفق في دليل الهوية.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://form-hub-company-kit.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9eff807c-fb58-495d-bc11-fbebe0f6fdce).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## الاستخدام المستقل للنماذج (Standalone forms)

- النماذج تُفتح وتُعبأ وتُطبع وتُصدّر PDF مباشرة؛ لا يتطلب الاستخدام الأساسي تسجيل دخول أو قاعدة بيانات أو إحالة إلكترونية إلى سلسلة موظفين.
- خانات التوقيع والمراجعة داخل المستندات مرجعية وورقية فقط، ولا تنفّذ موافقات أو تفويضات تلقائية ولا تمنع التنزيل.
- المسودات تُحفظ **يدويًا واختياريًا** داخل المتصفح الحالي فقط. تجنّب حفظ البيانات الحساسة على الأجهزة المشتركة، ولا تعتبر تخزين المتصفح سجلًا رسميًا.
- أرقام المستندات الحالية محلية لكل متصفح، وقد تتكرر بين الأجهزة؛ عند الحاجة إلى ترقيم رسمي موحد يجب اعتماد سجل مركزي مستقل.
- الرابط القديم `/workflows` يعرض الآن توجيهًا إلى مكتبة النماذج المستقلة؛ لا توجد محاكاة موافقات أو إحالات موظفين في واجهة الاستخدام.
- النموذج يُخصص بوظيفته ومحتواه وحساباته، لا بفرض دورة موافقات إلكترونية عليه.


## الموظفون والرواتب والتكاليف

هذا القسم محمي بتسجيل الدخول وصلاحية الرواتب، ومستقل عن استخدام النماذج المفتوح. يدعم إقفال المسير على الخادم وإعادة فتحه بسبب موثق، وحفظ نسخ الإقفال وسجل القيم السابقة واللاحقة. راجع [دليل إقفال المسير](docs/payroll-governance.md).

وثائق workflow القديمة توثق مراحل سابقة؛ لا تعيد تفعيل الإحالات أو سلاسل الاعتماد في الاستخدام الحالي.
