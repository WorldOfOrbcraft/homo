// The paleoCoast worker for a map in one of the site's extended projections: the same worker with those projections
// registered first (imports run before this module's body, and the body before any request arrives). The page starts
// this variant only while such a projection is chosen, so the default worker carries none of them. Each comes from its
// own /projections/<id> entry, so the worker carries those three and no other catalogue map.
import {register as registerMollweide} from '@dajiaohuang/orbcraft/projections/mollweide'
import {register as registerAzimuthalEqualArea} from '@dajiaohuang/orbcraft/projections/azimuthal-equal-area'
import {register as registerAzimuthalEquidistant} from '@dajiaohuang/orbcraft/projections/azimuthal-equidistant'
import './paleoCoast.worker'
registerMollweide()
registerAzimuthalEqualArea()
registerAzimuthalEquidistant()
